const { copyFileSync, mkdirSync } = require('node:fs');
const path = require('node:path');

const extensionRoot = path.resolve(__dirname, '..');
const destinationDirectory = path.join(extensionRoot, 'lib', 'browser', 'workbench');

mkdirSync(destinationDirectory, { recursive: true });
for (const asset of ['interlocking-white-or-monogram.png', 'orcode-app-icon.png', 'orcode-mark.png', 'orcode-wordmark.png']) {
    copyFileSync(
        path.join(extensionRoot, 'src', 'browser', 'workbench', asset),
        path.join(destinationDirectory, asset)
    );
}
copyFileSync(
    path.join(extensionRoot, 'src', 'browser', 'orcode-desktop-navigation.css'),
    path.join(extensionRoot, 'lib', 'browser', 'orcode-desktop-navigation.css')
);
copyFileSync(
    path.join(extensionRoot, 'src', 'browser', 'orcode-chat-animation.css'),
    path.join(extensionRoot, 'lib', 'browser', 'orcode-chat-animation.css')
);
