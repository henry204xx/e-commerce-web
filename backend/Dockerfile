FROM php:8.3-fpm-alpine AS php

RUN apk add --no-cache \
    postgresql-libs \
    icu-libs \
    freetype \
    libjpeg-turbo \
    libpng \
    libwebp \
    && apk add --no-cache --virtual .build-deps \
    postgresql-dev \
    icu-dev \
    freetype-dev \
    libjpeg-turbo-dev \
    libpng-dev \
    libwebp-dev \
    zlib-dev \
    autoconf \
    g++ \
    make \
    && docker-php-ext-configure gd \
        --with-freetype \
        --with-jpeg \
        --with-webp \
    && docker-php-ext-install -j$(nproc) pdo pdo_pgsql gd \
    && pecl install redis \
    && docker-php-ext-enable redis \
    && apk del .build-deps \
    && rm -rf /tmp/* /var/cache/apk/*

WORKDIR /var/www/html

COPY php/php.ini /usr/local/etc/php/conf.d/99-custom.ini
COPY src/ /var/www/html

RUN mkdir -p /var/www/html/uploads/products /var/www/html/uploads/stores /var/www/html/cache/htmlpurifier && \
    chown -R www-data:www-data /var/www/html && \
    chmod -R 775 /var/www/html/uploads /var/www/html/cache

EXPOSE 9000
CMD ["php-fpm"]

FROM nginx:stable-alpine AS nginx
RUN apk add --no-cache curl
COPY nginx/default.conf /etc/nginx/conf.d/default.conf
WORKDIR /var/www/html
COPY --from=php /var/www/html /var/www/html
RUN mkdir -p /var/www/html/uploads && \
    chown -R nginx:nginx /var/www/html/uploads
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
