module.exports = function (api) {
  api.cache(true);
  // babel-preset-expo adds the Reanimated/Worklets plugin and import.meta support itself.
  return {
    presets: ['babel-preset-expo'],
  };
};
