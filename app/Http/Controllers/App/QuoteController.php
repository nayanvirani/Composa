<?php

namespace App\Http\Controllers\App;

use App\Models\Quote;
use App\Services\ConfigurationSigner;
use App\Services\PlanLimits;
use App\Shopify\AdminApi;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/** B2B quote requests from configurators: review, reply, and turn into Shopify draft orders. */
class QuoteController extends Controller
{
    public const STATUSES = ['new', 'quoted', 'won', 'lost'];

    public function index(Request $request): Response
    {
        $shop = $this->shop();
        $query = $shop->quotes()->with('configurator:id,name')->latest();
        if (in_array($status = $request->string('status')->toString(), self::STATUSES, true)) {
            $query->where('status', $status);
        }
        if ($q = trim($request->string('q')->toString())) {
            $query->where(fn ($w) => $w->where('number', 'ilike', "%{$q}%")->orWhere('name', 'ilike', "%{$q}%")->orWhere('email', 'ilike', "%{$q}%")->orWhere('company', 'ilike', "%{$q}%"));
        }
        $quotes = $query->paginate(25)->withQueryString();

        return Inertia::render('Quotes/Index', [
            'enabled' => (bool) PlanLimits::for($shop)->feature('quotes', false),
            'quotes' => $quotes->through(fn (Quote $x) => [
                'id' => $x->id, 'number' => $x->number, 'status' => $x->status, 'name' => $x->name, 'company' => $x->company,
                'email' => $x->email, 'product' => $x->product_title, 'configurator' => $x->configurator?->name, 'quantity' => $x->quantity,
                'total_cents' => $x->total_cents, 'currency' => $x->currency, 'created_at' => $x->created_at?->toIso8601String(),
                'draft' => $x->draft_order_name,
            ]),
            'filters' => ['status' => $request->input('status'), 'q' => $request->input('q')],
            'counts' => ['all' => $shop->quotes()->count()] + collect(self::STATUSES)->mapWithKeys(fn ($s) => [$s => $shop->quotes()->where('status', $s)->count()])->all(),
        ]);
    }

    public function show(int $quote): JsonResponse
    {
        $x = $this->shop()->quotes()->with('configurator:id,name')->findOrFail($quote);

        return response()->json([
            'id' => $x->id, 'number' => $x->number, 'status' => $x->status, 'name' => $x->name, 'email' => $x->email, 'company' => $x->company,
            'phone' => $x->phone, 'message' => $x->message, 'notes' => $x->notes, 'rows' => $x->summary ?? [], 'quantity' => $x->quantity,
            'unit_cents' => (int) ($x->price['unit_cents'] ?? 0), 'total_cents' => $x->total_cents, 'currency' => $x->currency,
            'lines' => $x->price['lines'] ?? [], 'product' => $x->product_title, 'configurator' => $x->configurator?->name,
            'created_at' => $x->created_at?->toIso8601String(), 'draft' => $x->draft_order_name, 'invoice_url' => $x->invoice_url,
            'draft_admin_url' => $x->draft_order_id ? 'https://'.$this->shop()->domain.'/admin/draft_orders/'.ConfigurationSigner::numericId($x->draft_order_id) : null,
        ]);
    }

    public function update(Request $request, int $quote): JsonResponse
    {
        $data = $request->validate(['status' => 'in:'.implode(',', self::STATUSES), 'notes' => 'nullable|string|max:5000']);
        $x = $this->shop()->quotes()->findOrFail($quote);
        $x->fill($data)->save();

        return response()->json(['status' => $x->status, 'notes' => $x->notes]);
    }

    /**
     * Draft order for the quote: the configured product at the quoted unit price, linked add-on
     * products as their own lines (so inventory is reserved), and the spec as line properties.
     */
    public function draftOrder(Request $request, int $quote): JsonResponse
    {
        $shop = $this->shop();
        abort_unless((bool) PlanLimits::for($shop)->feature('quotes', false), 403, 'Quote requests are part of the Pro plan.');
        $x = $shop->quotes()->findOrFail($quote);
        abort_if((bool) $x->draft_order_id, 422, 'This quote already has a draft order.');
        abort_unless($x->variant_id, 422, 'This quote has no product variant.');
        $data = $request->validate(['unit_cents' => 'nullable|integer|min:0']);

        $components = $x->price['components'] ?? [];
        $linked = array_sum(array_map(fn ($c) => (int) $c['cents'] * (int) ($c['quantity'] ?? 1), $components));
        $unit = (int) ($data['unit_cents'] ?? $x->price['unit_cents'] ?? 0);
        $money = fn (int $cents) => ['amount' => number_format($cents / 100, 2, '.', ''), 'currencyCode' => $x->currency];
        $attributes = array_map(fn ($r) => ['key' => mb_substr((string) $r['label'], 0, 255), 'value' => mb_substr((string) $r['value'], 0, 255)], $x->summary ?? []);

        $lines = [[
            'variantId' => $x->variant_id,
            'quantity' => $x->quantity,
            'priceOverride' => $money(max(0, $unit - $linked)),
            'customAttributes' => array_merge($attributes, [['key' => 'Quote', 'value' => $x->number]]),
        ]];
        foreach ($components as $c) {
            $lines[] = [
                'variantId' => str_starts_with((string) $c['variant_id'], 'gid://') ? $c['variant_id'] : 'gid://shopify/ProductVariant/'.$c['variant_id'],
                'quantity' => (int) ($c['quantity'] ?? 1) * $x->quantity,
                'priceOverride' => $money((int) $c['cents']),
                'customAttributes' => [['key' => 'Quote', 'value' => $x->number]],
            ];
        }

        $result = AdminApi::for($shop)->mutate(
            'mutation($input: DraftOrderInput!) { draftOrderCreate(input: $input) { draftOrder { id name invoiceUrl } userErrors { field message } } }',
            ['input' => [
                'email' => $x->email,
                'note' => trim('Quote '.$x->number.' from '.$x->name.($x->company ? ' ('.$x->company.')' : '')."\n".($x->message ?? '')),
                'tags' => ['composa', 'quote'],
                'lineItems' => $lines,
            ]],
            'draftOrderCreate',
        );
        $draft = $result['draftOrder'] ?? null;
        abort_unless($draft, 502, 'Shopify did not create the draft order.');
        $x->forceFill(['draft_order_id' => $draft['id'], 'draft_order_name' => $draft['name'], 'invoice_url' => $draft['invoiceUrl'], 'status' => 'quoted'])->save();

        return $this->show($x->id);
    }
}
