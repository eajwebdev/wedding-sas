<?php

namespace App\Support;

use App\Models\Wedding;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Photos, logos and music in public/uploads/<wedding id>/. Plain files there need no storage link on shared hosting.
 * Images are redrawn and saved under a random name, which drops hidden data (like a photo's GPS position) and anything that isn't a picture.
 */
class Uploads
{
    private const MAX_FILES = 60;

    private const MAX_PIXELS = 50_000_000;

    private static function dir(int $weddingId): string
    {
        return rtrim(config('wedding.upload_path'), '/\\').DIRECTORY_SEPARATOR.$weddingId;
    }

    private static function receipts(int $weddingId): string
    {
        return rtrim(config('wedding.receipt_path'), '/\\').DIRECTORY_SEPARATOR.$weddingId;
    }

    /** Saves a payment receipt outside the public folder and returns its file name. */
    public static function storeReceipt(Wedding $wedding, UploadedFile $file): string
    {
        File::ensureDirectoryExists(self::receipts($wedding->id));
        $name = Str::lower(Str::random(24)).'.jpg';
        self::redraw($file, self::receiptPath($wedding->id, $name), 2048, false);

        return $name;
    }

    public static function receiptPath(int $weddingId, string $name): string
    {
        return self::receipts($weddingId).DIRECTORY_SEPARATOR.$name;
    }

    /** @return array{src: string, width?: int, height?: int} */
    public static function store(Wedding $wedding, UploadedFile $file, string $kind): array
    {
        $dir = self::dir($wedding->id);
        File::ensureDirectoryExists($dir);
        if (count(File::files($dir)) >= self::MAX_FILES) {
            self::fail('You have reached the limit of '.self::MAX_FILES.' files. Remove some photos, save, and try again tomorrow.');
        }
        if ($kind === 'music') {
            if ($file->getMimeType() !== 'audio/mpeg') {
                self::fail('Choose an MP3 file.');
            }
            $name = Str::lower(Str::random(24)).'.mp3';
            $file->move($dir, $name);

            return ['src' => "/uploads/{$wedding->id}/{$name}"];
        }

        $logo = $kind === 'logo';
        $name = Str::lower(Str::random(24)).($logo ? '.png' : '.jpg');
        [$w, $h] = self::redraw($file, $dir.DIRECTORY_SEPARATOR.$name, $logo ? 1024 : 2048, $logo);

        return ['src' => "/uploads/{$wedding->id}/{$name}", 'width' => $w, 'height' => $h];
    }

    /** Saves a clean copy of a picture: PNG when it keeps its transparent background, JPG otherwise. @return array{int, int} */
    private static function redraw(UploadedFile $file, string $path, int $limit, bool $transparent): array
    {
        [$width, $height] = @getimagesize($file->getRealPath()) ?: self::fail('That file is not a photo we can read. Use JPG, PNG or WebP.');
        if ($width * $height > self::MAX_PIXELS) {
            self::fail('That photo is too large. Use one under 50 megapixels.');
        }
        $image = @imagecreatefromstring(file_get_contents($file->getRealPath())) ?: self::fail('That file is not a photo we can read. Use JPG, PNG or WebP.');
        $image = self::upright($image, $file);
        [$width, $height] = [imagesx($image), imagesy($image)];
        $scale = min(1, $limit / max($width, $height));
        $w = max(1, (int) round($width * $scale));
        $h = max(1, (int) round($height * $scale));
        $canvas = imagecreatetruecolor($w, $h);
        if ($transparent) { // keep the transparent background
            imagealphablending($canvas, false);
            imagesavealpha($canvas, true);
        } else {
            imagefill($canvas, 0, 0, imagecolorallocate($canvas, 255, 255, 255));
        }
        imagecopyresampled($canvas, $image, 0, 0, 0, 0, $w, $h, $width, $height);
        if (! ($transparent ? imagepng($canvas, $path) : imagejpeg($canvas, $path, 86))) {
            self::fail('We could not save that photo. Try again.');
        }

        return [$w, $h];
    }

    /** Phones store sideways photos with a "turn me" note; apply it, because saving again drops the note. */
    private static function upright(\GdImage $image, UploadedFile $file): \GdImage
    {
        $turn = $file->getMimeType() === 'image/jpeg' && function_exists('exif_read_data')
            ? ([3 => 180, 6 => -90, 8 => 90][@exif_read_data($file->getRealPath())['Orientation'] ?? 1] ?? 0) : 0;

        return $turn ? imagerotate($image, $turn, 0) : $image;
    }

    /** Deletes files the saved invitation no longer uses. A day's grace keeps uploads that are not saved yet. */
    public static function removeUnused(Wedding $wedding): void
    {
        $dir = self::dir($wedding->id);
        if (! File::isDirectory($dir)) {
            return;
        }
        $used = json_encode($wedding->content, JSON_UNESCAPED_SLASHES);
        foreach (File::files($dir) as $file) {
            if ($file->getMTime() < time() - 86400 && ! str_contains($used, "/uploads/{$wedding->id}/{$file->getFilename()}")) {
                File::delete($file->getPathname());
            }
        }
    }

    /** Everything one wedding uploaded, folder included. */
    public static function deleteAll(int $weddingId): void
    {
        File::deleteDirectory(self::dir($weddingId));
        File::deleteDirectory(self::receipts($weddingId));
    }

    private static function fail(string $message): never
    {
        throw ValidationException::withMessages(['file' => $message]);
    }
}
