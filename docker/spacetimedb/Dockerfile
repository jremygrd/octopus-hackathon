# SpacetimeDB server with its data dir and signing keys on volumes owned by the image's user.
ARG SPACETIME_VERSION=v2.18.0
FROM clockworklabs/spacetime:${SPACETIME_VERSION}
USER root
RUN mkdir -p /data /home/spacetime/.config/spacetime \
  && chown -R spacetime:spacetime /data /home/spacetime/.config
USER spacetime
VOLUME ["/data", "/home/spacetime/.config/spacetime"]
EXPOSE 3000
CMD ["start", "--data-dir", "/data", "--listen-addr", "0.0.0.0:3000", "--non-interactive"]
