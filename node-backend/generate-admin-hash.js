const bcrypt = require('bcrypt');

// Password yang ingin di-hash
// Format: minimal 8 karakter, harus ada huruf besar, huruf kecil, angka, dan simbol
const password = 'Admin123@'; // Ganti dengan password yang Anda inginkan

console.log('\n🔐 Generating bcrypt hash for admin password...\n');

// Generate hash
bcrypt.hash(password, 10, (err, hash) => {
  if (err) {
    console.error('❌ Error generating hash:', err);
    return;
  }

  console.log('='.repeat(80));
  console.log('Password     :', password);
  console.log('='.repeat(80));
  console.log('Hashed Password:');
  console.log(hash);
  console.log('='.repeat(80));
  console.log('\nSQL Query untuk update password admin di database:');
  console.log('='.repeat(80));
  console.log(`UPDATE users SET password = '${hash}' WHERE email = 'admin@nimonspedia.com';`);
  console.log('='.repeat(80));

  // Verify the hash works
  bcrypt.compare(password, hash, (err, result) => {
    if (err) {
      console.error('❌ Error verifying hash:', err);
      return;
    }
    console.log('\n✅ Verification test:', result ? 'PASSED ✓' : 'FAILED ✗');

    if (result) {
      console.log('\n📝 Cara menggunakan:');
      console.log('1. Copy SQL query di atas');
      console.log('2. Jalankan di PostgreSQL database Anda');
      console.log('3. Login dengan:');
      console.log('   Email   : admin@nimonspedia.com');
      console.log('   Password: ' + password);
    }
    console.log('\n' + '='.repeat(80) + '\n');
  });
});
