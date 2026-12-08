<?php

namespace Database\Seeders;

use App\Filament\Resources\TemplateResource;
use App\Models\Template;
use App\Support\StarterTemplates;
use Illuminate\Database\Seeder;

/** Publishes the starter templates and their later updates, until staff make versions of their own. */
class TemplateSeeder extends Seeder
{
    /** Changelog texts of versions this seeder writes; any other version means staff edited the template. */
    private const SEEDED = ['Initial release', 'Starter update: layout preset and option pictures', 'Starter update: new layouts and styles'];

    private static function canonical(array $definition): string
    {
        return (string) json_encode(json_decode((string) json_encode($definition), true));
    }

    public function run(): void
    {
        foreach (StarterTemplates::all() as $i => $t) {
            $template = Template::query()->firstOrCreate(['key' => $t['key']], [
                'name' => $t['name'], 'category' => $t['category'], 'description' => $t['description'],
                'min_plan' => $t['min_plan'], 'featured' => $t['featured'], 'sort' => $i, 'status' => 'published',
            ]);
            // Earlier seeds stored category labels; the admin and website use keys.
            if ($template->category !== $t['category'] && ! array_key_exists($template->category, TemplateResource::CATEGORIES)) {
                $template->forceFill(['category' => $t['category']])->save();
            }
            $definition = $t['definition'] + ['presentation' => ['layout' => $t['layout'] ?? 'split', 'style' => $t['style'] ?? 'theme']];
            if (! $template->current_version_id) {
                $version = $template->versions()->create(['version' => 1, 'definition' => $definition, 'changelog' => self::SEEDED[0], 'rollout' => 'all', 'published_at' => now()]);
                $template->forceFill(['current_version_id' => $version->id])->save();

                continue;
            }
            // A newer starter definition becomes a new version, unless staff have made versions of
            // their own in super admin; those templates are theirs to update.
            $ownVersions = $template->versions()->whereNotIn('changelog', self::SEEDED)->exists();
            $current = $template->currentVersion;
            if (! $ownVersions && $current && self::canonical($current->definition) !== self::canonical($definition)) {
                $version = $template->versions()->create([
                    'version' => (int) $template->versions()->max('version') + 1,
                    'definition' => $definition,
                    'changelog' => self::SEEDED[array_key_last(self::SEEDED)],
                    'rollout' => 'all',
                    'published_at' => now(),
                ]);
                $template->forceFill(['current_version_id' => $version->id])->save();
            }
        }
    }
}
