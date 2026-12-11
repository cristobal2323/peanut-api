const fs = require("fs");
const path = require("path");
const { withDangerousMod } = require("expo/config-plugins");

// Xcode recientes rechazan pods cuyo deployment target es menor al mínimo soportado (15.0).
// Sube el target de cada pod al del proyecto.
const MARKER = "# trufa: min pod deployment target";
const SNIPPET = `
    ${MARKER}
    min_target = podfile_properties['ios.deploymentTarget'] || '15.1'
    installer.pods_project.targets.each do |target|
      target.build_configurations.each do |build_config|
        current = build_config.build_settings['IPHONEOS_DEPLOYMENT_TARGET']
        if current.nil? || Gem::Version.new(current) < Gem::Version.new(min_target)
          build_config.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = min_target
        end
      end
    end
`;

module.exports = function withMinPodDeploymentTarget(config) {
  return withDangerousMod(config, [
    "ios",
    (config) => {
      const podfile = path.join(config.modRequest.platformProjectRoot, "Podfile");
      const contents = fs.readFileSync(podfile, "utf8");
      if (!contents.includes(MARKER)) {
        const anchor = "post_install do |installer|";
        if (!contents.includes(anchor)) {
          throw new Error("withMinPodDeploymentTarget: no se encontró post_install en el Podfile");
        }
        fs.writeFileSync(podfile, contents.replace(anchor, anchor + SNIPPET));
      }
      return config;
    },
  ]);
};
