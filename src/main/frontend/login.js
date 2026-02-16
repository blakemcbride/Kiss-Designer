
/* global Server, Utils */

'use strict';

(async function () {

    const data = {
        username: 'user',
        password: 'password'
    };
    const res = await Server.call('', 'Login', data);
    if (res._Success) {
        Server.setUUID(res.uuid);
        Server.isLoggedIn = true;
        Utils.loadPage('screens/PageDesigner/PageDesigner');
    }

})();
