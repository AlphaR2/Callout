# The Reference Venue as a container (Fly.io, Render, Railway, any host that runs a long-lived Node process).
# It is a separate service from the app: it keeps live prices and open streams, so it does not run on Vercel's functions.
FROM node:22-alpine
WORKDIR /app
COPY venues/reference ./venues/reference
COPY work/paper/package/dist/lightweight-charts.standalone.production.js ./work/paper/package/dist/lightweight-charts.standalone.production.js
ENV VENUE_PORT=8080 NODE_ENV=production
EXPOSE 8080
CMD ["node", "venues/reference/server.mjs", "8080"]
