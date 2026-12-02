const { withAppBuildGradle } = require('@expo/config-plugins');

// Windows Ninja cannot compile the long generated React Native codegen paths.
// CMake hashes intermediate object directories when this limit is exceeded.
module.exports = config => withAppBuildGradle(config, config => {
  const marker = '// OneChurch: short CMake object paths for Windows builds';
  if (!config.modResults.contents.includes(marker)) {
    config.modResults.contents += `\n${marker}\nandroid {\n  externalNativeBuild {\n    cmake { buildStagingDirectory rootProject.file("../../../tmp/android-cxx") }\n  }\n  defaultConfig {\n    externalNativeBuild {\n      cmake { arguments "-DCMAKE_OBJECT_PATH_MAX=250" }\n    }\n  }\n}\n`;
  }
  return config;
});
