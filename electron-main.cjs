const { app, BrowserWindow, dialog } = require('electron');

let mainWindow;

async function waitForServer() {
  const deadline = Date.now() + 45000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch('http://127.0.0.1:3000/api/health');
      if (response.ok) return;
    } catch (_) {}
    await new Promise((resolve) => setTimeout(resolve, 350));
  }
  throw new Error('AuraPlay IPTV server did not start in time.');
}

app.whenReady().then(async () => {
  process.env.NODE_ENV = 'production';
  process.env.PORT = '3000';

  try {
    await import('./server.js');
    await waitForServer();

    mainWindow = new BrowserWindow({
      width: 1280,
      height: 800,
      minWidth: 900,
      minHeight: 600,
      title: 'AuraPlay IPTV',
      backgroundColor: '#121417',
      autoHideMenuBar: true,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    });

    mainWindow.loadURL('http://127.0.0.1:3000');
    mainWindow.on('closed', () => { mainWindow = null; });
  } catch (error) {
    dialog.showErrorBox('AuraPlay IPTV', error.message || String(error));
    app.quit();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
