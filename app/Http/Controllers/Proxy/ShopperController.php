<?php

namespace App\Http\Controllers\Proxy;

use App\Http\Controllers\Controller;
use App\Mail\TemplatedMail;
use App\Models\AnalyticsEvent;
use App\Models\Configuration;
use App\Models\Quote;
use App\Models\SavedDesign;
use App\Models\Shop;
use App\Services\ConfigurationFactory;
use App\Services\PlanLimits;
use App\Services\ProductCatalog;
use App\Services\SpecSheet;
use App\Services\StorefrontPublisher;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;

/**
 * Shopper features beyond add to cart, through the App Proxy: save & share a design, reopen a cart
 * line to edit it, and request a quote. Each one is a plan feature.
 */
class ShopperController extends Controller
{
    private function shop(Request $request): Shop
    {
        return $request->attributes->get('shop');
    }

    private function feature(Shop $shop, string $key): void
    {
        abort_unless((bool) PlanLimits::for($shop)->feature($key, false), 403, 'This feature is not available on this store’s plan.');
    }

    private function throttle(Request $request, string $bucket, int $perMinute): void
    {
        $key = 'proxy:'.$bucket.':'.$this->shop($request)->id.':'.$request->ip();
        abort_if(RateLimiter::tooManyAttempts($key, $perMinute), 429, 'Too many requests');
        RateLimiter::hit($key, 60);
    }

    private function validateDesign(Request $request): array
    {
        return $request->validate([
            'configurator_id' => 'required|integer',
            'answers' => 'array',
            'quantity' => 'integer|min:1|max:999',
            'product_id' => 'nullable|string|max:120',
            'variant_id' => 'nullable|string|max:120',
        ]);
    }

    private function link(Shop $shop, string $path): string
    {
        return 'https://'.$shop->domain.'/'.config('composa.shopify.proxy_prefix').'/'.config('composa.shopify.proxy_subpath').'/'.$path;
    }

    private function track(Shop $shop, int $configuratorId, string $type, ?int $value = null): void
    {
        AnalyticsEvent::query()->create(['shop_id' => $shop->id, 'configurator_id' => $configuratorId, 'type' => $type, 'value' => $value, 'occurred_at' => now()]);
    }

    /** Spec rows as Markdown lines for emails. */
    private static function summaryText(array $rows): string
    {
        return implode("\n", array_map(fn ($r) => '- '.$r['label'].': '.$r['value'], $rows));
    }

    // ---- Save & share -------------------------------------------------------------------------

    public function saveDesign(Request $request, ConfigurationFactory $factory): JsonResponse
    {
        $shop = $this->shop($request);
        $this->feature($shop, 'save_designs');
        $this->throttle($request, 'design', 20);
        $data = $this->validateDesign($request) + $request->validate(['email' => 'nullable|email:rfc|max:190']);

        $r = $factory->evaluate($shop, $data['configurator_id'], $data['answers'] ?? [], $data['quantity'] ?? 1, $data['product_id'] ?? null, $data['variant_id'] ?? null);
        $design = SavedDesign::query()->create([
            'id' => 'sd_'.Str::lower(Str::random(12)),
            'shop_id' => $shop->id,
            'configurator_id' => $r['configurator']->id,
            'answers' => $r['result']['answers'],
            'quantity' => $data['quantity'] ?? 1,
            'product_id' => $data['product_id'] ?? null,
            'variant_id' => $data['variant_id'] ?? null,
            'email' => $data['email'] ?? null,
            'expires_at' => now()->addDays(180),
        ]);
        $this->track($shop, $design->configurator_id, 'design_saved');
        if ($design->email) {
            $this->emailDesign($shop, $design);
        }

        return response()->json(['code' => $design->id, 'url' => $this->link($shop, 'd/'.$design->id)]);
    }

    public function emailDesign(Shop $shop, SavedDesign $design): void
    {
        if (! TemplatedMail::exists('design_saved')) {
            return;
        }
        $configurator = $design->configurator()->with('publishedVersion')->first();
        $rows = SpecSheet::rows($configurator?->publishedVersion?->definition ?? [], $design->answers, onlySummary: true);
        Mail::to($design->email)->queue(new TemplatedMail('design_saved', [
            'shop_name' => $shop->name ?? $shop->domain,
            'product' => $configurator?->base_product_title ?: $configurator?->name,
            'summary' => self::summaryText($rows),
            'link' => $this->link($shop, 'd/'.$design->id),
        ]));
    }

    public function sendDesign(Request $request, string $code): JsonResponse
    {
        $shop = $this->shop($request);
        $this->feature($shop, 'save_designs');
        $this->throttle($request, 'design-email', 5);
        $data = $request->validate(['email' => 'required|email:rfc|max:190']);
        $design = $shop->savedDesigns()->findOrFail($code);
        $design->forceFill(['email' => $data['email']])->save();
        $this->emailDesign($shop, $design);

        return response()->json(['sent' => true]);
    }

    /** /apps/composa/d/{code}: the configurator page, opened with the saved answers. */
    public function openDesign(Request $request, string $code, ProductCatalog $catalog): Response
    {
        $shop = $this->shop($request);
        $design = $shop->savedDesigns()->where(fn ($q) => $q->whereNull('expires_at')->orWhere('expires_at', '>', now()))->findOrFail($code);
        $configurator = $shop->configurators()->with('publishedVersion')->where('status', 'published')->findOrFail($design->configurator_id);
        $design->increment('views');
        $product = $configurator->base_product_id ? $catalog->product($shop, $configurator->base_product_id) : null;

        return response()->view('proxy.configure-page', [
            'configurator' => $configurator,
            'payload' => StorefrontPublisher::payload($configurator),
            'productHandle' => $product['handle'] ?? null,
            'initial' => ['answers' => $design->answers, 'quantity' => $design->quantity, 'variant_id' => $design->variant_id],
        ])->header('Content-Type', 'application/liquid');
    }

    // ---- Edit from cart -----------------------------------------------------------------------

    /** The answers behind a cart line, so the shopper can change them and replace the line. */
    public function configuration(Request $request, string $id): JsonResponse
    {
        $shop = $this->shop($request);
        $this->feature($shop, 'edit_in_cart');
        $this->throttle($request, 'edit', 60);
        $configuration = Configuration::query()->where('shop_id', $shop->id)->where('status', 'cart')->findOrFail($id);

        return response()->json([
            'configurator_id' => $configuration->configurator_id,
            'answers' => $configuration->answers,
            'quantity' => $configuration->quantity,
            'variant_id' => $configuration->variant_id,
        ]);
    }

    // ---- Quote requests -----------------------------------------------------------------------

    public function requestQuote(Request $request, ConfigurationFactory $factory): JsonResponse
    {
        $shop = $this->shop($request);
        $this->feature($shop, 'quotes');
        $this->throttle($request, 'quote', 6);
        $data = $this->validateDesign($request) + $request->validate([
            'name' => 'required|string|max:120',
            'email' => 'required|email:rfc|max:190',
            'company' => 'nullable|string|max:160',
            'phone' => 'nullable|string|max:40',
            'message' => 'nullable|string|max:3000',
        ]);

        $r = $factory->evaluate($shop, $data['configurator_id'], $data['answers'] ?? [], $data['quantity'] ?? 1, $data['product_id'] ?? null, $data['variant_id'] ?? null, $request->input('country'));
        if (! $r['result']['valid']) {
            return response()->json(['message' => 'Please complete the configuration first.', 'errors' => $r['result']['errors']], 422);
        }
        $configurator = $r['configurator'];
        $definition = $configurator->publishedVersion->definition;
        $rows = SpecSheet::rows($definition, $r['result']['answers']);

        $quote = DB::transaction(function () use ($shop, $configurator, $data, $r, $rows) {
            // Locking the shop row serialises numbering, so two requests never share a number.
            Shop::query()->whereKey($shop->id)->lockForUpdate()->first();
            $next = 1001 + Quote::query()->where('shop_id', $shop->id)->count();

            return Quote::query()->create([
                'shop_id' => $shop->id,
                'configurator_id' => $configurator->id,
                'number' => 'Q-'.$next,
                'status' => 'new',
                'name' => $data['name'],
                'email' => mb_strtolower($data['email']),
                'company' => $data['company'] ?? null,
                'phone' => $data['phone'] ?? null,
                'message' => $data['message'] ?? null,
                'answers' => $r['result']['answers'],
                'summary' => $rows,
                'price' => $r['result']['price'],
                'quantity' => $data['quantity'] ?? 1,
                'total_cents' => (int) $r['result']['price']['total_cents'],
                'currency' => $shop->currency,
                'variant_id' => $r['base_variant']['id'] ?? null,
                'product_title' => $configurator->base_product_title ?: $configurator->name,
            ]);
        });
        $this->track($shop, $configurator->id, 'quote', $quote->total_cents);

        $tokens = [
            'number' => $quote->number, 'product' => $quote->product_title, 'name' => $quote->name, 'email' => $quote->email,
            'company' => $quote->company ? '· '.$quote->company : '', 'summary' => self::summaryText($rows), 'quantity' => $quote->quantity,
            'total' => number_format($quote->total_cents / 100, 2).' '.$quote->currency, 'message' => (string) $quote->message,
            'shop_name' => $shop->name ?? $shop->domain,
        ];
        if ($shop->email && TemplatedMail::exists('quote_received')) {
            Mail::to($shop->email)->queue((new TemplatedMail('quote_received', $tokens))->replyTo($quote->email, $quote->name));
        }
        if (TemplatedMail::exists('quote_confirmation')) {
            Mail::to($quote->email)->queue(new TemplatedMail('quote_confirmation', $tokens));
        }

        return response()->json(['number' => $quote->number]);
    }
}
