<?php

use App\Http\Controllers\Proxy\ShopperController;
use App\Http\Controllers\Proxy\StorefrontController;
use Illuminate\Support\Facades\Route;

/*
| Storefront through the Shopify App Proxy: https://{shop}/apps/composa/* → APP_URL/proxy/*.
| Middleware "proxy" verifies Shopify's signature and resolves the shop.
*/

Route::get('configurators/{id}', [StorefrontController::class, 'configurator'])->whereNumber('id')->name('configurator');
Route::post('price', [StorefrontController::class, 'price'])->name('price');
Route::post('configurations', [StorefrontController::class, 'createConfiguration'])->name('configurations.store');
Route::post('uploads', [StorefrontController::class, 'presignUpload'])->name('uploads.presign');
Route::post('uploads/{id}/complete', [StorefrontController::class, 'completeUpload'])->name('uploads.complete');
Route::post('events', [StorefrontController::class, 'events'])->name('events');
Route::get('configure/{handle}', [StorefrontController::class, 'page'])->name('page');
Route::get('image/{configId}.png', [StorefrontController::class, 'image'])->name('image');

// Save & share, edit from cart, quote requests (plan features).
Route::post('designs', [ShopperController::class, 'saveDesign'])->name('designs.store');
Route::post('designs/{code}/email', [ShopperController::class, 'sendDesign'])->where('code', 'sd_[a-z0-9]+')->name('designs.email');
Route::get('d/{code}', [ShopperController::class, 'openDesign'])->where('code', 'sd_[a-z0-9]+')->name('designs.open');
Route::get('configurations/{id}', [ShopperController::class, 'configuration'])->where('id', 'cfg_[a-z0-9]+')->name('configurations.show');
Route::post('quotes', [ShopperController::class, 'requestQuote'])->name('quotes.store');
