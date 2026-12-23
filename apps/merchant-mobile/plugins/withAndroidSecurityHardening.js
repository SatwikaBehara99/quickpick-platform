const fs = require('fs');
const path = require('path');
const { withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

const NETWORK_SECURITY_CONFIG_XML = `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="false" />
</network-security-config>
`;

/**
 * Hardens the generated Android native project for release distribution:
 * - Disables Android Auto Backup / adb backup (android:allowBackup="false")
 * - Disables cleartext HTTP traffic at the application & network-security-config layers
 */
function withAndroidSecurityHardening(config) {
  config = withAndroidManifest(config, (modConfig) => {
    const application = modConfig.modResults?.manifest?.application?.[0];
    if (application && application.$) {
      application.$['android:allowBackup'] = 'false';
      application.$['android:usesCleartextTraffic'] = 'false';
      application.$['android:networkSecurityConfig'] = '@xml/network_security_config';
    }
    return modConfig;
  });

  config = withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const resXmlDir = path.join(
        modConfig.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'res',
        'xml',
      );
      await fs.promises.mkdir(resXmlDir, { recursive: true });
      await fs.promises.writeFile(
        path.join(resXmlDir, 'network_security_config.xml'),
        NETWORK_SECURITY_CONFIG_XML,
        'utf8',
      );
      return modConfig;
    },
  ]);

  return config;
}

module.exports = withAndroidSecurityHardening;
