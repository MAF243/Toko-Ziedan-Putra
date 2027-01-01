FROM postgres:17.11-alpine@sha256:b0f9560a2de083e2cc7382e75f808c7381a32852a7ec49117deedb300e552b24
# The official entrypoint supports starting directly as postgres. No privilege
# transition is needed: retain initdb/pg_dump/pg_restore and remove unused gosu.
RUN apk upgrade --no-cache && apk add --no-cache 'libssl3>=3.5.9-r0' 'libcrypto3>=3.5.9-r0' && rm /usr/local/bin/gosu
USER postgres
