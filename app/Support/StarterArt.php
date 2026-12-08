<?php

namespace App\Support;

/**
 * Small line drawings for the starter templates' picture tiles, so a template looks finished in the
 * preview before the merchant adds product photos. Returned as SVG data URIs.
 */
final class StarterArt
{
    private const INK = '#2B2B28';

    private static function uri(string $body, string $bg = '#F6F4EF'): string
    {
        $svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="'.$bg.'"/>'.$body.'</svg>';

        return 'data:image/svg+xml;utf8,'.rawurlencode($svg);
    }

    /** Diamond cuts seen from above: round, oval, princess, emerald. */
    public static function stone(string $cut): string
    {
        $stroke = 'fill="#FFFFFF" stroke="'.self::INK.'" stroke-width="2.5" stroke-linejoin="round"';
        $facet = 'fill="none" stroke="'.self::INK.'" stroke-width="1.2" opacity=".55"';

        return self::uri(match ($cut) {
            'oval' => '<ellipse cx="60" cy="60" rx="28" ry="40" '.$stroke.'/><ellipse cx="60" cy="60" rx="14" ry="22" '.$facet.'/><path d="M60 20 L60 38 M60 82 L60 100 M32 60 L46 60 M74 60 L88 60" '.$facet.'/>',
            'princess' => '<rect x="26" y="26" width="68" height="68" '.$stroke.'/><path d="M26 26 L94 94 M94 26 L26 94" '.$facet.'/><rect x="44" y="44" width="32" height="32" '.$facet.'/>',
            'emerald' => '<path d="M38 18 H82 L94 30 V90 L82 102 H38 L26 90 V30 Z" '.$stroke.'/><path d="M44 30 H76 L82 36 V84 L76 90 H44 L38 84 V36 Z" '.$facet.'/><path d="M50 42 H70 V78 H50 Z" '.$facet.'/>',
            default => '<circle cx="60" cy="60" r="36" '.$stroke.'/><circle cx="60" cy="60" r="18" '.$facet.'/><path d="M60 24 L60 42 M60 78 L60 96 M24 60 L42 60 M78 60 L96 60 M35 35 L47 47 M85 85 L73 73 M85 35 L73 47 M35 85 L47 73" '.$facet.'/>',
        });
    }

    /** A wood board with grain lines in the species' colour. */
    public static function wood(string $base, string $grain): string
    {
        $lines = '';
        foreach ([24, 38, 54, 70, 86, 100] as $i => $y) {
            $lines .= '<path d="M0 '.$y.' C30 '.($y - 6 + $i % 3 * 4).' 70 '.($y + 6).' 120 '.($y - 2).'" fill="none" stroke="'.$grain.'" stroke-width="2" opacity=".7"/>';
        }

        return self::uri($lines.'<ellipse cx="78" cy="58" rx="9" ry="5" fill="none" stroke="'.$grain.'" stroke-width="2"/>', $base);
    }

    /** A T-shirt outline with the embroidery position marked. */
    public static function placement(string $where): string
    {
        $mark = match ($where) {
            'sleeve' => '<rect x="22" y="40" width="14" height="10" rx="2" fill="#FF4F00"/>',
            'back' => '<rect x="44" y="40" width="32" height="20" rx="3" fill="#FF4F00"/><text x="60" y="100" font-family="sans-serif" font-size="11" text-anchor="middle" fill="'.self::INK.'">BACK</text>',
            default => '<rect x="66" y="40" width="14" height="10" rx="2" fill="#FF4F00"/>',
        };

        return self::uri('<path d="M40 20 Q60 30 80 20 L104 34 L96 54 L86 50 L86 104 L34 104 L34 50 L24 54 L16 34 Z" fill="#FFFFFF" stroke="'.self::INK.'" stroke-width="2.5" stroke-linejoin="round"/>'.$mark);
    }

    /** A gift box seen from the front, with as many compartments as it holds. */
    public static function box(int $slots): string
    {
        $cols = $slots > 3 ? 3 : $slots;
        $rows = (int) ceil($slots / $cols);
        $cells = '';
        for ($r = 0; $r < $rows; $r++) {
            for ($c = 0; $c < $cols; $c++) {
                $cells .= '<rect x="'.(26 + $c * (68 / $cols) + 3).'" y="'.(44 + $r * (48 / $rows) + 3).'" width="'.(68 / $cols - 6).'" height="'.(48 / $rows - 6).'" rx="3" fill="#F1E7D6" stroke="'.self::INK.'" stroke-width="1.2"/>';
            }
        }

        return self::uri('<rect x="20" y="38" width="80" height="60" rx="4" fill="#FFFFFF" stroke="'.self::INK.'" stroke-width="2.5"/>'.$cells.'<path d="M60 24 C50 14 40 22 52 30 M60 24 C70 14 80 22 68 30 M60 24 V38" fill="none" stroke="#FF4F00" stroke-width="2.5"/>');
    }
}
