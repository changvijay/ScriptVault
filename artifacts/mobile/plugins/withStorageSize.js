const { withGradleProperties } = require('expo/config-plugins');

/** Android gives AsyncStorage 6 MB by default, which a large script library outgrows. */
module.exports = (config, { megabytes }) =>
  withGradleProperties(config, c => {
    const key = 'AsyncStorage_db_size_in_MB';
    c.modResults = c.modResults.filter(p => !(p.type === 'property' && p.key === key));
    c.modResults.push({ type: 'property', key, value: String(megabytes) });
    return c;
  });
