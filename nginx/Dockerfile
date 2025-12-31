FROM nginx:stable-alpine

# Install curl for healthcheck
RUN apk add --no-cache curl

# Copy nginx configuration
COPY nginx.conf /etc/nginx/nginx.conf
COPY default.conf /etc/nginx/conf.d/default.conf

# Create directories
RUN mkdir -p /var/www/frontend /var/www/uploads

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
