<?php

$password = 'Password123@';
$seedFilePath = __DIR__ . '/seed.sql';

if (!file_exists($seedFilePath)) {
    die("Error: seed.sql not found at $seedFilePath\n");
}

$seedContent = file_get_contents($seedFilePath);
if ($seedContent === false) {
    die("Error: Cannot read seed.sql\n");
}

echo "Generating 20 unique bcrypt hashes...\n";
$hashes = [];
for ($i = 0; $i < 20; $i++) {
    $hashes[] = password_hash($password, PASSWORD_BCRYPT);
    echo "  Generated hash " . ($i + 1) . "/20\r";
}
echo "\n All hashes generated\n\n";

echo "Updating buyer passwords...\n";
$buyerPattern = '/(\(\'buyer\d+@example\.com\', \')(\$2y\$[^\']*)(\', \'BUYER\')/';
$buyerCount = 0;
$seedContent = preg_replace_callback($buyerPattern, function($matches) use ($hashes, &$buyerCount) {
    $newHash = $hashes[$buyerCount];
    $buyerCount++;
    echo "  Updated buyer{$buyerCount}\n";
    return $matches[1] . $newHash . $matches[3];
}, $seedContent);

echo "\nUpdating seller passwords...\n";
$sellerPattern = '/(\(\'seller\d+@example\.com\', \')(\$2y\$[^\']*)(\', \'SELLER\')/';
$sellerCount = 0;
$seedContent = preg_replace_callback($sellerPattern, function($matches) use ($hashes, &$sellerCount) {
    $newHash = $hashes[10 + $sellerCount];
    $sellerCount++;
    echo "  Updated seller{$sellerCount}\n";
    return $matches[1] . $newHash . $matches[3];
}, $seedContent);

if (file_put_contents($seedFilePath, $seedContent) === false) {
    die("\n Error: Cannot write to seed.sql\n");
}

echo "Done!\n";
?>