{{flutter_js}}
{{flutter_build_config}}

const base = new URL('.', document.currentScript.src).href;
const config = {
  entrypointBaseUrl: base,
  assetBase: base,
  canvasKitBaseUrl: new URL('canvaskit/', base).href,
};
const notify = (name, detail) => window.dispatchEvent(new CustomEvent(name, { detail }));
_flutter.loader.load({
  config,
  onEntrypointLoaded: async (initializer) => {
    try {
      const engine = await initializer.initializeEngine({
        multiViewEnabled: true,
        ...config,
      });
      notify('loam-flutter-ready', await engine.runApp());
    } catch (error) {
      notify('loam-flutter-failed', error);
    }
  },
}).catch((error) => notify('loam-flutter-failed', error));
