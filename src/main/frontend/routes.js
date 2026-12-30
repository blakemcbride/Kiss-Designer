/* global Router */

'use strict';

/**
 * Application route table.  See kiss/Router.js for the route-definition format.
 */

(function () {

    //  Logs in by itself and goes on to the designer
    Router.add('/login', { page: 'login', auth: false });

    //  The designer needs the full viewport, so it replaces the whole body
    Router.add('/', { page: 'screens/PageDesigner/PageDesigner' });

})();
