const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

// Android blocks plain HTTP by default. Allow it only in builds that use a local API.
const withLocalApi = (config) =>
  withAndroidManifest(config, (result) => {
    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(result.modResults);
    if (process.env.EXPO_PUBLIC_API_URL?.startsWith('http://')) {
      application.$['android:usesCleartextTraffic'] = 'true';
    } else {
      delete application.$['android:usesCleartextTraffic'];
    }
    return result;
  });

module.exports = ({ config }) => withLocalApi(config);
