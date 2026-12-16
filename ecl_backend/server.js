const { createApp } = require('./app'); // also loads .env (through db.js)

const port = Number(process.env.PORT) || 3000;
createApp().listen(port, (err) => {
    if (err) {
        console.error('Could not start the server:', err.message);
        process.exit(1);
    }
    console.log(`Server running on http://localhost:${port}`);
});
