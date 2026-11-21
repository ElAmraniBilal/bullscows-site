FROM node:24-alpine
WORKDIR /app
COPY package.json server.js index.html 404.html style.css config.js sw.js icon.svg manifest.webmanifest robots.txt ./
COPY js ./js
ENV NODE_ENV=production
EXPOSE 3000
CMD ["node", "server.js"]
