# Third-party notices

The [MIT license](LICENSE) covers original EZTYN CONSOLE SIMULATOR code, not third-party
software, fonts, artwork, trademarks, or emulator distributions. No trademark rights are granted.

## Bundled material

- Inter Regular, SemiBold and Bold: [SIL Open Font License 1.1](client/public/fonts/LICENSE.txt).
- Lucide 1.61.0 paths in client/src/artwork.ts: [ISC and Feather MIT notices](client/public/LUCIDE-LICENSE.txt).
- Cloudscape and AWS SDK packages: see the inventory and the preserved upstream license,
  NOTICE and third-party files below. Cloudscape global styles include Open Sans.
- The EZTYN mark was supplied for this project and is not offered as reusable MIT artwork.

## Reading the inventory

[Full license texts and credits](client/public/licenses.txt) ship at /licenses.txt in the console.
Numbers refer to sections in that file. Identical texts are grouped without removing source credits.
This snapshot covers 374 npm lockfile entries (including development tools and nested copies).
303 installed manifests matched their locked name, version and license.
The other 71 optional entries were not installed; their declarations are not proof of package contents.
Shared texts are identified separately where a package omitted a license file.
The inventory is not a claim that every listed package ships in the browser.

Run `node scripts/notices.mjs` from the root after a full Linux x64 GNU install to refresh both files.
Review other platform binaries and any new license exceptions before distribution.
Lightning CSS and its native bindings are MPL-2.0 build tools; if redistributed,
provide the corresponding covered source for the exact release under its applicable terms.

## External distributions

The Dockerfiles reference Node on Alpine, Amazon Linux, and an independently downloaded
[emulator](https://aws.amazon.com/products/developer-tools/emulator/). They are not licensed by this repository.
The emulator publisher describes CC0-1.0 source with Apache-2.0 vendor exceptions.
Inspect each actual image, RPM and any override separately before redistribution; floating versions
and OS packages are not covered by this npm inventory.

## npm inventory

| Package and version | Declared license | Text sections or evidence |
| --- | --- | --- |
| `@aws-sdk/checksums@3.1002.9` | Apache-2.0 | 4 |
| `@aws-sdk/client-account@3.1189.0` | Apache-2.0 | 5 |
| `@aws-sdk/client-acm@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-acm-pca@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-amplify@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-api-gateway@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-apigatewayv2@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-appconfig@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-application-auto-scaling@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-apprunner@3.1189.0` | Apache-2.0 | 5 |
| `@aws-sdk/client-appsync@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-athena@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-auto-scaling@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-backup@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-batch@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-bedrock@3.1189.0` | Apache-2.0 | 7 |
| `@aws-sdk/token-providers@3.1189.0` | Apache-2.0 | 8 |
| `@aws-sdk/client-billing@3.1189.0` | Apache-2.0 | 9 |
| `@aws-sdk/client-cloudcontrol@3.1189.0` | Apache-2.0 | 5 |
| `@aws-sdk/client-cloudformation@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-cloudfront@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-cloudhsm-v2@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-cloudtrail@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-cloudwatch@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-cloudwatch-logs@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-codeartifact@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-codebuild@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-codecommit@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-codepipeline@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-cognito-identity@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-cognito-identity-provider@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-config-service@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-database-migration-service@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-datasync@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-dax@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-direct-connect@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-docdb@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-dynamodb@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-dynamodb-streams@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-ec2@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-ecr@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-ecr-public@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-ecs@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-efs@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-eks@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-elastic-beanstalk@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-elastic-load-balancing@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-elastic-load-balancing-v2@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-elasticache@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-emr@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-emr-containers@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-emr-serverless@3.1189.0` | Apache-2.0 | 10 |
| `@aws-sdk/client-eventbridge@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-firehose@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-fsx@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-glue@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-guardduty@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-iam@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-iot@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-kafka@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-keyspaces@3.1189.0` | Apache-2.0 | 10 |
| `@aws-sdk/client-kinesis@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-kinesis-analytics-v2@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-kinesis-video@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-kms@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-lambda@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-lightsail@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-mediatailor@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-memorydb@3.1189.0` | Apache-2.0 | 5 |
| `@aws-sdk/client-mq@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-neptune@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-opensearch@3.1189.0` | Apache-2.0 | 5 |
| `@aws-sdk/client-organizations@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-pipes@3.1189.0` | Apache-2.0 | 10 |
| `@aws-sdk/client-pricing@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-ram@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-rds@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-redshift@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-redshift-serverless@3.1189.0` | Apache-2.0 | 10 |
| `@aws-sdk/client-resource-groups@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-resource-groups-tagging-api@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-route-53@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-s3@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-sagemaker@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-scheduler@3.1189.0` | Apache-2.0 | 10 |
| `@aws-sdk/client-secrets-manager@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-service-catalog@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-service-quotas@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-servicediscovery@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-ses@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-sesv2@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-sfn@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-signer@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-sns@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-sqs@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-ssm@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-sso-admin@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-storage-gateway@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-sts@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-transfer@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-wafv2@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/client-xray@3.1189.0` | Apache-2.0 | 6 |
| `@aws-sdk/core@3.981.4` | Apache-2.0 | 11 |
| `@aws-sdk/credential-provider-env@3.972.88` | Apache-2.0 | 8 |
| `@aws-sdk/credential-provider-http@3.972.91` | Apache-2.0 | Declared; shared text 6 |
| `@aws-sdk/credential-provider-ini@3.973.35` | Apache-2.0 | 8 |
| `@aws-sdk/credential-provider-login@3.972.96` | Apache-2.0 | Declared; shared text 6 |
| `@aws-sdk/credential-provider-node@3.972.102` | Apache-2.0 | 8 |
| `@aws-sdk/credential-provider-process@3.972.88` | Apache-2.0 | 12 |
| `@aws-sdk/credential-provider-sso@3.973.32` | Apache-2.0 | 12 |
| `@aws-sdk/credential-provider-web-identity@3.972.94` | Apache-2.0 | 12 |
| `@aws-sdk/dynamodb-codec@3.973.64` | Apache-2.0 | 8 |
| `@aws-sdk/endpoint-cache@3.972.11` | Apache-2.0 | 13 |
| `@aws-sdk/middleware-endpoint-discovery@3.972.41` | Apache-2.0 | 6 |
| `@aws-sdk/middleware-sdk-api-gateway@3.972.39` | Apache-2.0 | 8 |
| `@aws-sdk/middleware-sdk-ec2@3.972.76` | Apache-2.0 | 8 |
| `@aws-sdk/middleware-sdk-rds@3.972.76` | Apache-2.0 | 6 |
| `@aws-sdk/middleware-sdk-route53@3.972.30` | Apache-2.0 | 6 |
| `@aws-sdk/middleware-sdk-s3@3.972.95` | Apache-2.0 | 4 |
| `@aws-sdk/middleware-sdk-sqs@3.972.52` | Apache-2.0 | 4 |
| `@aws-sdk/nested-clients@3.998.7` | Apache-2.0 | Declared; shared text 6 |
| `@aws-sdk/signature-v4-multi-region@3.996.53` | Apache-2.0 | 4 |
| `@aws-sdk/token-providers@3.1188.0` | Apache-2.0 | 8 |
| `@aws-sdk/types@3.975.2` | Apache-2.0 | 8 |
| `@aws-sdk/util-dynamodb@3.996.10` | Apache-2.0 | 8 |
| `@aws-sdk/xml-builder@3.972.45` | Apache-2.0 | 8 |
| `@aws/lambda-invoke-store@0.3.0` | Apache-2.0 | 14 |
| `@babel/runtime@7.29.19` | MIT | 15 |
| `@cloudscape-design/collection-hooks@1.0.113` | Apache-2.0 | 14, 16 |
| `@cloudscape-design/component-toolkit@1.0.0-beta.201` | Apache-2.0 | 17, 18 |
| `@cloudscape-design/components@3.0.1439` | Apache-2.0 | 17, 19, 20 |
| `weekstart@1.1.0` | MIT | 21 |
| `@cloudscape-design/global-styles@1.0.73` | Apache-2.0 | 14, 16, 22 |
| `@cloudscape-design/test-utils-core@1.0.99` | Apache-2.0 | 14, 16 |
| `@cloudscape-design/theming-runtime@1.0.144` | Apache-2.0 | 14, 16 |
| `@dnd-kit/accessibility@3.1.1` | MIT | 23 |
| `@dnd-kit/core@6.3.1` | MIT | 23 |
| `@dnd-kit/sortable@7.0.2` | MIT | 23 |
| `@dnd-kit/utilities@3.2.2` | MIT | 23 |
| `@esbuild/aix-ppc64@0.28.2` | MIT | Lockfile only |
| `@esbuild/android-arm@0.28.2` | MIT | Lockfile only |
| `@esbuild/android-arm64@0.28.2` | MIT | Lockfile only |
| `@esbuild/android-x64@0.28.2` | MIT | Lockfile only |
| `@esbuild/darwin-arm64@0.28.2` | MIT | Lockfile only |
| `@esbuild/darwin-x64@0.28.2` | MIT | Lockfile only |
| `@esbuild/freebsd-arm64@0.28.2` | MIT | Lockfile only |
| `@esbuild/freebsd-x64@0.28.2` | MIT | Lockfile only |
| `@esbuild/linux-arm@0.28.2` | MIT | Lockfile only |
| `@esbuild/linux-arm64@0.28.2` | MIT | Lockfile only |
| `@esbuild/linux-ia32@0.28.2` | MIT | Lockfile only |
| `@esbuild/linux-loong64@0.28.2` | MIT | Lockfile only |
| `@esbuild/linux-mips64el@0.28.2` | MIT | Lockfile only |
| `@esbuild/linux-ppc64@0.28.2` | MIT | Lockfile only |
| `@esbuild/linux-riscv64@0.28.2` | MIT | Lockfile only |
| `@esbuild/linux-s390x@0.28.2` | MIT | Lockfile only |
| `@esbuild/linux-x64@0.28.2` | MIT | Declared; shared text 24 |
| `@esbuild/netbsd-arm64@0.28.2` | MIT | Lockfile only |
| `@esbuild/netbsd-x64@0.28.2` | MIT | Lockfile only |
| `@esbuild/openbsd-arm64@0.28.2` | MIT | Lockfile only |
| `@esbuild/openbsd-x64@0.28.2` | MIT | Lockfile only |
| `@esbuild/openharmony-arm64@0.28.2` | MIT | Lockfile only |
| `@esbuild/sunos-x64@0.28.2` | MIT | Lockfile only |
| `@esbuild/win32-arm64@0.28.2` | MIT | Lockfile only |
| `@esbuild/win32-ia32@0.28.2` | MIT | Lockfile only |
| `@esbuild/win32-x64@0.28.2` | MIT | Lockfile only |
| `@fastify/accept-negotiator@2.1.3` | MIT | 25 |
| `@fastify/ajv-compiler@4.0.9` | MIT | 25 |
| `@fastify/deepmerge@3.2.4` | MIT | 25 |
| `@fastify/error@4.3.0` | MIT | 26 |
| `@fastify/fast-json-stringify-compiler@5.2.0` | MIT | 25 |
| `@fastify/forwarded@3.1.2` | MIT | 27 |
| `@fastify/merge-json-schemas@0.2.2` | MIT | 28 |
| `@fastify/proxy-addr@5.1.3` | MIT | 29 |
| `@fastify/send@4.2.1` | MIT | 30 |
| `@fastify/static@11.0.0` | MIT | 31 |
| `@formatjs/ecma402-abstract@2.3.6` | MIT | 32 |
| `@formatjs/fast-memoize@2.2.7` | MIT | 32 |
| `@formatjs/icu-messageformat-parser@2.11.4` | MIT | 32 |
| `@formatjs/icu-skeleton-parser@1.8.16` | MIT | 32 |
| `@formatjs/intl-localematcher@0.6.2` | MIT | 32 |
| `@isaacs/nonrecursive-glob-match@1.1.0` | BlueOak-1.0.0 | 33 |
| `@lukeed/ms@2.0.2` | MIT | 34 |
| `@material/material-color-utilities@0.3.0` | Apache-2.0 | 35 |
| `@oxc-project/types@0.161.0` | MIT | 36 |
| `@pinojs/redact@0.4.0` | MIT | 37 |
| `@rolldown/binding-android-arm-eabi@1.4.0` | MIT | Lockfile only |
| `@rolldown/binding-android-arm64@1.4.0` | MIT | Lockfile only |
| `@rolldown/binding-darwin-arm64@1.4.0` | MIT | Lockfile only |
| `@rolldown/binding-darwin-x64@1.4.0` | MIT | Lockfile only |
| `@rolldown/binding-freebsd-x64@1.4.0` | MIT | Lockfile only |
| `@rolldown/binding-linux-arm-gnueabihf@1.4.0` | MIT | Lockfile only |
| `@rolldown/binding-linux-arm64-gnu@1.4.0` | MIT | Lockfile only |
| `@rolldown/binding-linux-arm64-musl@1.4.0` | MIT | Lockfile only |
| `@rolldown/binding-linux-ppc64-gnu@1.4.0` | MIT | Lockfile only |
| `@rolldown/binding-linux-s390x-gnu@1.4.0` | MIT | Lockfile only |
| `@rolldown/binding-linux-x64-gnu@1.4.0` | MIT | Declared; shared text 38 |
| `@rolldown/binding-linux-x64-musl@1.4.0` | MIT | Lockfile only |
| `@rolldown/binding-openharmony-arm64@1.4.0` | MIT | Lockfile only |
| `@rolldown/binding-wasm32-wasi@1.4.0` | MIT | Lockfile only |
| `@rolldown/binding-win32-arm64-msvc@1.4.0` | MIT | Lockfile only |
| `@rolldown/binding-win32-x64-msvc@1.4.0` | MIT | Lockfile only |
| `@rolldown/pluginutils@1.1.2` | MIT | 39 |
| `@smithy/core@3.42.1` | Apache-2.0 | 4 |
| `@smithy/credential-provider-imds@4.6.0` | Apache-2.0 | 8 |
| `@smithy/fetch-http-handler@5.8.1` | Apache-2.0 | 8 |
| `@smithy/middleware-compression@4.6.2` | Apache-2.0 | 8 |
| `@smithy/node-http-handler@4.14.2` | Apache-2.0 | 8 |
| `@smithy/signature-v4@5.7.6` | Apache-2.0 | 8 |
| `@smithy/types@4.21.0` | Apache-2.0 | 4 |
| `@types/node@26.6.12` | MIT | 40 |
| `@types/prop-types@15.7.15` | MIT | 40 |
| `@types/react@18.3.32` | MIT | 40 |
| `@types/react-dom@18.3.7` | MIT | 40 |
| `@typescript/typescript-aix-ppc64@7.0.2` | Apache-2.0 | Lockfile only |
| `@typescript/typescript-darwin-arm64@7.0.2` | Apache-2.0 | Lockfile only |
| `@typescript/typescript-darwin-x64@7.0.2` | Apache-2.0 | Lockfile only |
| `@typescript/typescript-freebsd-arm64@7.0.2` | Apache-2.0 | Lockfile only |
| `@typescript/typescript-freebsd-x64@7.0.2` | Apache-2.0 | Lockfile only |
| `@typescript/typescript-linux-arm@7.0.2` | Apache-2.0 | Lockfile only |
| `@typescript/typescript-linux-arm64@7.0.2` | Apache-2.0 | Lockfile only |
| `@typescript/typescript-linux-loong64@7.0.2` | Apache-2.0 | Lockfile only |
| `@typescript/typescript-linux-mips64el@7.0.2` | Apache-2.0 | Lockfile only |
| `@typescript/typescript-linux-ppc64@7.0.2` | Apache-2.0 | Lockfile only |
| `@typescript/typescript-linux-riscv64@7.0.2` | Apache-2.0 | Lockfile only |
| `@typescript/typescript-linux-s390x@7.0.2` | Apache-2.0 | Lockfile only |
| `@typescript/typescript-linux-x64@7.0.2` | Apache-2.0 | 41, 42 |
| `@typescript/typescript-netbsd-arm64@7.0.2` | Apache-2.0 | Lockfile only |
| `@typescript/typescript-netbsd-x64@7.0.2` | Apache-2.0 | Lockfile only |
| `@typescript/typescript-openbsd-arm64@7.0.2` | Apache-2.0 | Lockfile only |
| `@typescript/typescript-openbsd-x64@7.0.2` | Apache-2.0 | Lockfile only |
| `@typescript/typescript-sunos-x64@7.0.2` | Apache-2.0 | Lockfile only |
| `@typescript/typescript-win32-arm64@7.0.2` | Apache-2.0 | Lockfile only |
| `@typescript/typescript-win32-x64@7.0.2` | Apache-2.0 | Lockfile only |
| `@vitejs/plugin-react@6.3.1` | MIT | 43 |
| `abstract-logging@2.0.1` | MIT | Declared MIT, standard terms 44 |
| `ace-builds@1.45.2` | BSD-3-Clause | 45 |
| `ajv@8.20.0` | MIT | 46 |
| `ajv-formats@3.0.1` | MIT | 47 |
| `fast-uri@3.1.9` | BSD-3-Clause | 48 |
| `ansi-regex@6.6.0` | MIT | 49 |
| `ansi-styles@6.2.3` | MIT | 49 |
| `atomic-sleep@1.0.0` | MIT | 50 |
| `avvio@9.3.1` | MIT | 51 |
| `balanced-match@4.0.4` | MIT | 52 |
| `bowser@2.15.1` | MIT | 53 |
| `brace-expansion@5.1.4` | MIT | 54 |
| `chalk@6.0.1` | MIT | 49 |
| `cliui@9.0.1` | ISC | 55 |
| `string-width@7.2.0` | MIT | 49 |
| `clsx@1.2.1` | MIT | 34 |
| `concurrently@10.1.0` | MIT | 56 |
| `content-disposition@3.1.0` | MIT | 57 |
| `cookie@2.0.2` | MIT | 58 |
| `css-selector-tokenizer@0.8.0` | MIT | 59 |
| `css.escape@1.5.1` | MIT | 60 |
| `cssesc@3.0.0` | MIT | 60 |
| `csstype@3.2.4` | MIT | 61 |
| `d3-path@1.0.9` | BSD-3-Clause | 62 |
| `d3-shape@1.3.7` | BSD-3-Clause | 63 |
| `date-fns@2.30.0` | MIT | 64 |
| `decimal.js@10.6.0` | MIT | 65 |
| `depd@2.0.0` | MIT | 66 |
| `dequal@2.0.3` | MIT | 67 |
| `detect-libc@2.1.2` | Apache-2.0 | 68 |
| `dom-helpers@5.2.1` | MIT | 69 |
| `emoji-regex@10.6.0` | MIT | 60 |
| `esbuild@0.28.2` | MIT | 24 |
| `escalade@3.2.0` | MIT | 34 |
| `escape-html@1.0.3` | MIT | 70 |
| `fast-decode-uri-component@1.0.1` | MIT | 71 |
| `fast-deep-equal@3.1.3` | MIT | 72 |
| `fast-json-stringify@7.4.1` | MIT | 73 |
| `fast-querystring@1.1.2` | MIT | 74 |
| `fast-uri@4.2.4` | BSD-3-Clause | 48 |
| `fastify@5.12.9` | MIT | 75 |
| `fastify-plugin@6.0.1` | MIT | 31 |
| `fastparse@1.1.2` | MIT | 76 |
| `fastq@1.20.3` | ISC | 77 |
| `fdir@6.5.0` | MIT | 78 |
| `fflate@0.8.3` | MIT | 79 |
| `find-my-way@9.10.2` | MIT | 80 |
| `fsevents@2.3.3` | MIT | Lockfile only |
| `get-caller-file@2.0.5` | ISC | 81 |
| `get-east-asian-width@1.7.0` | MIT | 49 |
| `glob@14.0.9` | BlueOak-1.0.0 | 82 |
| `http-errors@2.0.1` | MIT | 83 |
| `inherits@2.0.4` | ISC | 84 |
| `intl-messageformat@10.7.18` | BSD-3-Clause | 85 |
| `ipaddr.js@2.5.0` | MIT | 86 |
| `js-tokens@4.0.0` | MIT | 87 |
| `json-schema-ref-resolver@3.0.1` | MIT | 88 |
| `json-schema-traverse@1.0.0` | MIT | 72 |
| `light-my-request@6.8.4` | BSD-3-Clause | 89 |
| `lightningcss@1.33.0` | MPL-2.0 | 90 |
| `lightningcss-android-arm64@1.33.0` | MPL-2.0 | Lockfile only |
| `lightningcss-darwin-arm64@1.33.0` | MPL-2.0 | Lockfile only |
| `lightningcss-darwin-x64@1.33.0` | MPL-2.0 | Lockfile only |
| `lightningcss-freebsd-x64@1.33.0` | MPL-2.0 | Lockfile only |
| `lightningcss-linux-arm-gnueabihf@1.33.0` | MPL-2.0 | Lockfile only |
| `lightningcss-linux-arm64-gnu@1.33.0` | MPL-2.0 | Lockfile only |
| `lightningcss-linux-arm64-musl@1.33.0` | MPL-2.0 | Lockfile only |
| `lightningcss-linux-x64-gnu@1.33.0` | MPL-2.0 | 90 |
| `lightningcss-linux-x64-musl@1.33.0` | MPL-2.0 | Lockfile only |
| `lightningcss-win32-arm64-msvc@1.33.0` | MPL-2.0 | Lockfile only |
| `lightningcss-win32-x64-msvc@1.33.0` | MPL-2.0 | Lockfile only |
| `loose-envify@1.4.0` | MIT | 91 |
| `lru-cache@11.6.0` | BlueOak-1.0.0 | 33 |
| `mime@3.0.0` | MIT | 92 |
| `minimatch@11.0.13` | BlueOak-1.0.0 | 93 |
| `minipass@7.1.3` | BlueOak-1.0.0 | 33 |
| `mnemonist@0.38.3` | MIT | 94 |
| `mnth@2.0.0` | MIT | 95 |
| `nanoid@3.3.20` | MIT | 96 |
| `napi-windows-process-start-time@0.1.0` | MIT | Lockfile only |
| `object-assign@4.1.1` | MIT | 97 |
| `obliterator@1.6.1` | MIT | 98 |
| `on-exit-leak-free@2.1.2` | MIT | 99 |
| `path-scurry@3.0.3` | BlueOak-1.0.0 | 33 |
| `picocolors@1.1.1` | ISC | 100 |
| `picomatch@4.0.7` | MIT | 101 |
| `pino@10.4.0` | MIT | 102 |
| `pino-abstract-transport@3.0.0` | MIT | 103 |
| `pino-std-serializers@7.1.0` | MIT | 104 |
| `postcss@8.5.35` | MIT | 105 |
| `process-warning@5.1.1` | MIT | 26 |
| `prop-types@15.8.1` | MIT | 106 |
| `react-is@16.13.1` | MIT | 107 |
| `quick-format-unescaped@4.0.4` | MIT | 108 |
| `react@18.3.1` | MIT | 107 |
| `react-dom@18.3.1` | MIT | 107 |
| `react-is@18.3.1` | MIT | 107 |
| `react-router@7.18.7` | MIT | 109 |
| `react-router-dom@7.18.7` | MIT | 109 |
| `cookie@1.1.1` | MIT | 58 |
| `set-cookie-parser@2.7.3` | MIT | 110 |
| `react-transition-group@4.4.5` | BSD-3-Clause | 111 |
| `real-require@1.0.0` | MIT | 112 |
| `require-from-string@2.0.2` | MIT | 113 |
| `ret@0.5.1` | MIT | 114 |
| `reusify@1.1.0` | MIT | 115 |
| `rfdc@1.4.1` | MIT | 116 |
| `rolldown@1.4.0` | MIT | 38, 117 |
| `rxjs@7.8.2` | Apache-2.0 | 118 |
| `safe-regex2@5.1.2` | MIT | 119 |
| `safe-stable-stringify@2.5.0` | MIT | 120 |
| `scheduler@0.23.2` | MIT | 107 |
| `secure-json-parse@4.1.1` | BSD-3-Clause | 121 |
| `semver@7.8.6` | ISC | 122 |
| `set-cookie-parser@4.0.0` | MIT | 110 |
| `setprototypeof@1.2.0` | ISC | 123 |
| `shell-quote@1.12.0` | MIT | 124 |
| `sonic-boom@4.2.1` | MIT | 125 |
| `source-map-js@1.3.0` | BSD-3-Clause | 126 |
| `split2@4.2.0` | ISC | 127 |
| `statuses@2.0.2` | MIT | 128 |
| `string-width@8.3.0` | MIT | 49 |
| `strip-ansi@7.2.0` | MIT | 49 |
| `supports-color@11.0.0` | MIT | 49 |
| `thread-stream@4.2.1` | MIT | 99 |
| `tinyglobby@0.2.17` | MIT | 129 |
| `toad-cache@3.7.4` | MIT | 130 |
| `toidentifier@1.0.1` | MIT | 131 |
| `tree-kill@1.2.2` | MIT | 132 |
| `tslib@2.9.1` | 0BSD | 133, 134 |
| `tsx@4.23.16` | MIT | 135 |
| `typescript@7.0.2` | Apache-2.0 | 41, 42 |
| `undici-types@8.9.0` | MIT | 136 |
| `vite@8.4.2` | MIT | 137 |
| `weekstart@2.0.0` | MIT | 21 |
| `wrap-ansi@9.0.2` | MIT | 49 |
| `string-width@7.2.0` | MIT | 49 |
| `y18n@5.0.8` | ISC | 138 |
| `yargs@18.2.0` | MIT | 139 |
| `yargs-parser@22.0.0` | ISC | 140 |
