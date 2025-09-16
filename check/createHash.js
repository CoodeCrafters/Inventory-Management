// createHash.js
const bcrypt = require('bcryptjs');

// !!! CHANGE THIS to the password you want !!!
const password = 'coodecrafters'; 

bcrypt.hash(password, 12).then(hash => {
    console.log('Your Hashed Password Is:');
    console.log(hash);
});