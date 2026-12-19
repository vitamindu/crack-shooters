# CRACK SHOOTERS 게임 서버(server/). 웹 클라이언트는 GitHub Pages로 따로 배포한다.
#   docker build -t crack-shooters-server .
#   docker run --init -p 8787:8787 crack-shooters-server
# 환경 변수: PORT, HOST, ALLOWED_ORIGINS, DATA_DIR — server/src/main.ts 참고

FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run server:build

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production \
    PORT=8787
COPY package.json package-lock.json ./
# 번들은 외부 패키지(ws)만 node_modules에서 읽는다
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY --from=build /app/dist-server ./dist-server
# 계정 파일은 /data(Fly 볼륨, root 소유)에 쓰므로 root로 실행한다. 볼륨이 없으면 ./.data
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8787)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
STOPSIGNAL SIGTERM
CMD ["node", "dist-server/main.mjs"]
