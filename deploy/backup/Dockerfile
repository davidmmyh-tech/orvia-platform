# Nightly encrypted Postgres backups to Cloudflare R2 (SETUP.md step 0.10).
FROM postgres:18-alpine
RUN apk add --no-cache age rclone
COPY backup.sh restore.sh /usr/local/bin/
COPY crontab /etc/crontabs/root
RUN chmod +x /usr/local/bin/backup.sh /usr/local/bin/restore.sh
CMD ["crond", "-f", "-l", "8"]
