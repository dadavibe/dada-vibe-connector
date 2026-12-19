FROM node:22-alpine
LABEL io.modelcontextprotocol.server.name="com.dadavibe/dada-vibe-connector"
WORKDIR /app
ENV DADA_DISABLE_CARD_PING=1
COPY package.json LICENSE README.md ./
COPY bin ./bin
RUN chmod +x /app/bin/dada-vibe-mcp.js /app/bin/dada-vibe-connector
USER node
ENTRYPOINT ["node", "/app/bin/dada-vibe-mcp.js"]
