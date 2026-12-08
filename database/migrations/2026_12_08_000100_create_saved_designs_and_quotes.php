<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Saved designs (shoppers save or share a configuration as a link) and quote requests (B2B:
 * shoppers ask for a price instead of buying; merchants turn quotes into draft orders).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('saved_designs', function (Blueprint $table) {
            $table->string('id', 40)->primary()->comment('sd_… — the code in /apps/composa/d/{code}');
            $table->foreignId('shop_id')->constrained()->cascadeOnDelete();
            $table->foreignId('configurator_id')->constrained()->cascadeOnDelete();
            $table->jsonb('answers');
            $table->unsignedInteger('quantity')->default(1);
            $table->string('product_id')->nullable();
            $table->string('variant_id')->nullable();
            $table->string('email')->nullable();
            $table->unsignedInteger('views')->default(0);
            $table->timestamp('expires_at')->nullable();
            $table->timestamps();
            $table->index(['shop_id', 'created_at']);
        });

        Schema::create('quotes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('shop_id')->constrained()->cascadeOnDelete();
            $table->foreignId('configurator_id')->nullable()->constrained()->nullOnDelete();
            $table->string('number', 20)->comment('Q-1001, per shop');
            $table->string('status', 16)->default('new')->comment('new, quoted, won, lost');
            $table->string('name');
            $table->string('email');
            $table->string('company')->nullable();
            $table->string('phone', 40)->nullable();
            $table->text('message')->nullable();
            $table->jsonb('answers');
            $table->jsonb('summary')->comment('Spec rows shown to the merchant');
            $table->jsonb('price')->comment('Engine price breakdown at request time (shop currency)');
            $table->unsignedInteger('quantity')->default(1);
            $table->unsignedBigInteger('total_cents')->default(0);
            $table->string('currency', 3);
            $table->string('variant_id')->nullable();
            $table->string('product_title')->nullable();
            $table->string('draft_order_id')->nullable();
            $table->string('draft_order_name')->nullable();
            $table->string('invoice_url', 1024)->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();
            $table->unique(['shop_id', 'number']);
            $table->index(['shop_id', 'status', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('quotes');
        Schema::dropIfExists('saved_designs');
    }
};
