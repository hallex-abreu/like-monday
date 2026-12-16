# syntax=docker/dockerfile:1

# ---- build (cross-compile nativo: roda no arch do host, gera p/ TARGETARCH) ----
FROM --platform=$BUILDPLATFORM golang:1.24 AS build
WORKDIR /src

COPY go.mod go.sum ./
RUN go mod download

COPY . .

ARG TARGETOS TARGETARCH
RUN CGO_ENABLED=0 GOOS=$TARGETOS GOARCH=$TARGETARCH \
    go build -ldflags="-s -w" -o /out/api ./cmd/api

# ---- runtime ----
FROM debian:bookworm-slim
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY --from=build /out/api ./api
RUN mkdir -p /app/uploads

ENV GIN_MODE=release
EXPOSE 8080
CMD ["./api"]
