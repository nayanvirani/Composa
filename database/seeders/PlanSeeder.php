<?php

namespace Database\Seeders;

use App\Models\Plan;
use App\Support\PlanCatalog;
use Illuminate\Database\Seeder;

/** Creates the four plans once and adds new feature keys. Existing values stay as super admin set them. */
class PlanSeeder extends Seeder
{
    public function run(): void
    {
        foreach (PlanCatalog::defaults() as $plan) {
            $model = Plan::query()->firstOrCreate(['handle' => $plan['handle']], $plan + ['is_public' => true]);
            // Features added in later releases reach existing plans; values set in super admin stay.
            $features = ($model->features ?? []) + $plan['features'];
            if ($features !== $model->features) {
                $model->forceFill(['features' => $features])->save();
            }
        }
    }
}
