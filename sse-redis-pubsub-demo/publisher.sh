#/bin/sh
DEFAULT_TYPE=10

TYPE="${1:-$DEFAULT_TYPE}"
curl http://localhost:3000/publish?msg=$TYPE
