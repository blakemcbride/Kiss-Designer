
/* global Server, Router */

'use strict';

(async function () {

    const data = {
        username: 'user',
        password: 'password'
    };
    const res = await Server.call('', 'Login', data);
    if (res._Success) {
        Server.setUUID(res.uuid);
        Server.setBootId(res._BootId);   //  record the server instance this session belongs to
        Router.replace(Router.returnTarget());
    }

})();
