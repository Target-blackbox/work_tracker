const fs = require('fs');
const path = require('path');

const srcIcon = "C:\\Users\\Akhil\\.gemini\\antigravity-ide\\brain\\aa0ba9ed-cd5d-408a-b87e-aac7233ccd2c\\app_icon_1784471734017.png";
const srcAdaptive = "C:\\Users\\Akhil\\.gemini\\antigravity-ide\\brain\\aa0ba9ed-cd5d-408a-b87e-aac7233ccd2c\\adaptive_icon_fg_1784471752135.png";

const destDir = path.join(__dirname, 'assets');

if (!fs.existsSync(destDir)) {
  fs.mkdirSync(destDir, { recursive: true });
}

try {
  fs.copyFileSync(srcIcon, path.join(destDir, 'icon.png'));
  fs.copyFileSync(srcIcon, path.join(destDir, 'notification-icon.png'));
  fs.copyFileSync(srcIcon, path.join(destDir, 'splash-icon.png'));
  console.log("Successfully copied main icon, notification icon, and splash icon.");
} catch (err) {
  console.error("Error copying icon: ", err.message);
}

try {
  fs.copyFileSync(srcAdaptive, path.join(destDir, 'adaptive-icon.png'));
  console.log("Successfully copied adaptive icon.");
} catch (err) {
  console.error("Error copying adaptive icon: ", err.message);
}
