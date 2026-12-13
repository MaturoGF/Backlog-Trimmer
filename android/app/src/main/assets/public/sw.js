/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-afac4cd2'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "registerSW.js",
    "revision": "1872c500de691dce40960bb85481de07"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "fc7d0e04ce14bc53507136ad6a21268b"
  }, {
    "url": "pwa-512x512.png",
    "revision": "19ab29cd0b8152c1f23780aa832d71f3"
  }, {
    "url": "pwa-192x192.png",
    "revision": "8ef43d82532c923b152dc508dcb76048"
  }, {
    "url": "index.html",
    "revision": "5deeec6962eb8b9be22c5ce13f25575b"
  }, {
    "url": "icon.svg",
    "revision": "9fc04926bce6b7f6f9fd164505ba8e66"
  }, {
    "url": "icon-maskable.svg",
    "revision": "49a0598d8a180d31e78006255c62bacf"
  }, {
    "url": "favicon.ico",
    "revision": "c7e53bc49ddac5f675cd5a88e70e9f6c"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "3c76f5891f855ef65ef4e8e0691726c2"
  }, {
    "url": "assets/web-DdcIEaQB.js",
    "revision": null
  }, {
    "url": "assets/index-BfVkS4HR.css",
    "revision": null
  }, {
    "url": "assets/index-BVilCKGq.js",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "3c76f5891f855ef65ef4e8e0691726c2"
  }, {
    "url": "favicon.ico",
    "revision": "c7e53bc49ddac5f675cd5a88e70e9f6c"
  }, {
    "url": "icon.svg",
    "revision": "9fc04926bce6b7f6f9fd164505ba8e66"
  }, {
    "url": "pwa-192x192.png",
    "revision": "8ef43d82532c923b152dc508dcb76048"
  }, {
    "url": "pwa-512x512.png",
    "revision": "19ab29cd0b8152c1f23780aa832d71f3"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "fc7d0e04ce14bc53507136ad6a21268b"
  }, {
    "url": "manifest.webmanifest",
    "revision": "30dd26489854744f15108326f87d8103"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html")));
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
