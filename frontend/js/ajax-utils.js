const AjaxUtils = (function() {
    'use strict';

    function sanitizeHeaders(headers) {
        const sanitized = {};
        const allowedHeaders = ['Content-Type', 'Accept', 'X-Requested-With'];

        for (let key in headers) {
            if (headers.hasOwnProperty(key) && allowedHeaders.includes(key)) {
                sanitized[key] = String(headers[key]).replace(/[\r\n]/g, '');
            }
        }

        return sanitized;
    }

    function validateUrl(url) {
        try {
            const urlObj = new URL(url, window.location.origin);
            const allowedProtocols = ['http:', 'https:'];

            if (!allowedProtocols.includes(urlObj.protocol)) {
                throw new Error('Invalid protocol');
            }

            return urlObj.href;
        } catch (error) {
            throw new Error('Invalid URL: ' + error.message);
        }
    }

    function createXHR() {
        if (window.XMLHttpRequest) {
            return new XMLHttpRequest();
        } else if (window.ActiveXObject) {
            try {
                return new ActiveXObject('Msxml2.XMLHTTP');
            } catch (e) {
                try {
                    return new ActiveXObject('Microsoft.XMLHTTP');
                } catch (e) {
                    throw new Error('XMLHttpRequest not supported');
                }
            }
        }
        throw new Error('XMLHttpRequest not supported');
    }

    function ajax(options) {
        return new Promise(function(resolve, reject) {
            const defaults = {
                method: 'GET',
                url: '',
                headers: {},
                data: null,
                credentials: false,
                timeout: 30000,
                contentType: 'application/json'
            };

            const config = Object.assign({}, defaults, options);

            let validatedUrl;
            try {
                validatedUrl = validateUrl(config.url);
            } catch (error) {
                reject(new Error('URL validation failed: ' + error.message));
                return;
            }

            const xhr = createXHR();
            const method = config.method.toUpperCase();

            xhr.open(method, validatedUrl, true);

            if (config.credentials) {
                xhr.withCredentials = true;
            }

            xhr.timeout = config.timeout;

            const sanitizedHeaders = sanitizeHeaders(config.headers);
            for (let key in sanitizedHeaders) {
                xhr.setRequestHeader(key, sanitizedHeaders[key]);
            }

            if (config.data && !(config.data instanceof FormData)) {
                xhr.setRequestHeader('Content-Type', config.contentType);
            }

            xhr.setRequestHeader('X-Requested-With', 'XMLHttpRequest');

            xhr.onload = function() {
                if (xhr.status >= 200 && xhr.status < 300) {
                    let response;
                    try {
                        const contentType = xhr.getResponseHeader('Content-Type') || '';
                        if (contentType.includes('application/json')) {
                            response = JSON.parse(xhr.responseText);
                        } else {
                            response = xhr.responseText;
                        }
                        resolve({
                            data: response,
                            status: xhr.status,
                            statusText: xhr.statusText,
                            headers: xhr.getAllResponseHeaders()
                        });
                    } catch (error) {
                        reject(new Error('Failed to parse response: ' + error.message));
                    }
                } else {
                    let errorData;
                    try {
                        errorData = JSON.parse(xhr.responseText);
                    } catch (e) {
                        errorData = { message: xhr.statusText };
                    }

                    // Handle session expiration (401 Unauthorized)
                    if (xhr.status === 401 && errorData.data && errorData.data.reason === 'session_expired') {
                        // Clear local session data
                        if (typeof Auth !== 'undefined' && Auth.clearSession) {
                            Auth.clearSession();
                        }

                        // Show alert to user
                        alert('Sesi Anda telah berakhir. Silakan login kembali.');

                        // Redirect to login page
                        window.location.href = '/login';
                        return;
                    }

                    reject({
                        data: errorData,
                        status: xhr.status,
                        statusText: xhr.statusText
                    });
                }
            };

            xhr.onerror = function() {
                reject(new Error('Network error occurred'));
            };

            xhr.ontimeout = function() {
                reject(new Error('Request timeout'));
            };

            xhr.onabort = function() {
                reject(new Error('Request aborted'));
            };

            let requestData = null;
            if (config.data) {
                if (config.data instanceof FormData) {
                    requestData = config.data;
                } else if (typeof config.data === 'object') {
                    requestData = JSON.stringify(config.data);
                } else {
                    requestData = config.data;
                }
            }

            xhr.send(requestData);
        });
    }

    function get(url, options) {
        return ajax(Object.assign({}, options, {
            method: 'GET',
            url: url
        }));
    }

    function post(url, data, options) {
        return ajax(Object.assign({}, options, {
            method: 'POST',
            url: url,
            data: data
        }));
    }

    function put(url, data, options) {
        return ajax(Object.assign({}, options, {
            method: 'PUT',
            url: url,
            data: data
        }));
    }

    function del(url, options) {
        return ajax(Object.assign({}, options, {
            method: 'DELETE',
            url: url
        }));
    }

    return {
        ajax: ajax,
        request: ajax,
        get: get,
        post: post,
        put: put,
        delete: del
    };
})();
