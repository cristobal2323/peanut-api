const { withPodfileProperties, withXcodeProject } = require("expo/config-plugins");

// expo-router usa APIs de iOS 16 (UIMenu subtitle); con 15.1 no compila en Xcode recientes.
const IOS_DEPLOYMENT_TARGET = "16.0";

module.exports = function withPodfilePropertiesPlugin(config) {
  config = withPodfileProperties(config, (config) => {
    config.modResults = config.modResults ?? {};
    config.modResults["newArchEnabled"] = "true";
    config.modResults["ios.buildReactNativeFromSource"] = "true";
    config.modResults["ios.deploymentTarget"] = IOS_DEPLOYMENT_TARGET;
    return config;
  });

  // El target de la app debe coincidir con el de los pods.
  return withXcodeProject(config, (config) => {
    const configurations = config.modResults.pbxXCBuildConfigurationSection();
    for (const entry of Object.values(configurations)) {
      if (entry && entry.buildSettings && entry.buildSettings.IPHONEOS_DEPLOYMENT_TARGET) {
        entry.buildSettings.IPHONEOS_DEPLOYMENT_TARGET = IOS_DEPLOYMENT_TARGET;
      }
    }
    return config;
  });
};
