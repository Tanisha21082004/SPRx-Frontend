#!/usr/bin/env bash
export NODE_INSTALLATION_VERSION=$(sed 's/^v//' "$(dirname "${BASH_SOURCE[0]}")/../.nvmrc")
export REPOSITORY_RID="ri.stemma.main.repository.013f7136-6aef-479c-af2f-52d0df18654a"
export REQUESTS_CA_BUNDLE=${SSL_CERT_FILE} # Used by the Python requests module
