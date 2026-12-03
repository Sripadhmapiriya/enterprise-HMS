module.exports = {
  apps: [
    {
      name: 'atriowings-hms',
      cwd: '.',
      script: 'server.js',
      instances: 1,
      exec_mode: 'fork',
      env: {
        NODE_ENV: 'production',
      },
    },
  ],
};
