
/* global $$, Utils, Server */

'use strict';

(async function () {

    $$('page-designer').onclick(function () {
        Utils.cleanup();
        Utils.loadPage('screens/PageDesigner/PageDesigner');
    });

    $$('logout').onclick(function () {
        Server.logout();
    });


})();
