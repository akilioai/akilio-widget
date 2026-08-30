(function loadAkilioWidget(document) {
  'use strict';

  var loader = document.currentScript;
  if (!loader || loader.dataset.akilioLoaderStarted === 'true') return;
  loader.dataset.akilioLoaderStarted = 'true';

  var release = document.createElement('script');
  var releasePath = '__AKILIO_RELEASE_PATH__';
  release.src = new URL(releasePath, loader.src).href;
  release.async = true;
  release.dataset.akilioRelease = '__AKILIO_VERSION__';

  for (var index = 0; index < loader.attributes.length; index += 1) {
    var attribute = loader.attributes[index];
    if (attribute.name.indexOf('data-') === 0) {
      release.setAttribute(attribute.name, attribute.value);
    }
  }

  release.removeAttribute('data-akilio-loader-started');
  release.addEventListener('load', function () {
    window.dispatchEvent(
      new CustomEvent('akilio:loader-ready', {
        detail: {
          version: '__AKILIO_VERSION__',
          url: release.src,
        },
      })
    );
  });
  release.addEventListener('error', function () {
    delete loader.dataset.akilioLoaderStarted;
    window.dispatchEvent(
      new CustomEvent('akilio:loader-error', {
        detail: {
          version: '__AKILIO_VERSION__',
          url: release.src,
        },
      })
    );
    console.error('[Akilio] Unable to load widget release', release.src);
  });

  loader.parentNode.insertBefore(release, loader.nextSibling);
})(document);
