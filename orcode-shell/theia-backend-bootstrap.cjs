'use strict';

const backendPath = process.env.ORCODE_THEIA_BACKEND;
if (!backendPath) throw new Error('The ORCODE Theia backend path is not configured.');

const send = process.send?.bind(process);
if (send) {
    process.send = server => {
        const address = server && typeof server.address === 'function' ? server.address() : server;
        if (address && typeof address === 'object' && Number.isInteger(address.port)) {
            send({ type: 'orcode-theia-listening', port: address.port });
        }
    };
}

require(backendPath);
