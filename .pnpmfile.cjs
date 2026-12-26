// These packages run on Node 26 but their published `engines` ranges still exclude it,
// which `engineStrict` rejects. Drop an entry once its package ships a range that allows Node 26.
const NODE_ENGINE_OVERRIDES = {
    cloudevents: ">=20 <=26",
};

function readPackage(pkg) {
    const node = NODE_ENGINE_OVERRIDES[pkg.name];
    return node ? { ...pkg, engines: { ...pkg.engines, node } } : pkg;
}

module.exports = { hooks: { readPackage } };
