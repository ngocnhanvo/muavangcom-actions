#!/usr/bin/env python3
"""Coordinate project-owned identity across Mua Vang repos. Never touch installed CMS data."""
import collections, json, pathlib, re, subprocess, sys

BASES = {'astro':'23ab9a1a1f9e1556909efbd4eedd83edccf0c3d8','php':'d0887c628ad78d9fa7f8ec8451207b24b05ea8c4','actions':'a6a2a91d024e3ae69e794cd27d9f825fea7b1dc8'}
TOKENS = ["TEMPLATE_EDITORIAL_ADMIN_MAX_TOTAL_ATTACHMENT_BYTES","TEMPLATE_MINI_FRAGMENT_NESTED_COMPONENT_UNSUPPORTED","TEMPLATE_EDITORIAL_ADMIN_MAX_CONVERSATION_MESSAGES","template_editorial_admin_conversation_index_key","template_editorial_admin_attachments_too_large","template_editorial_admin_cleanup_expired_files","template_editorial_admin_valid_conversation_id","template_editorial_admin_conversation_invalid","template_editorial_admin_conversation_missing","template_editorial_admin_attachment_payloads","template_editorial_admin_conversation_append","template_editorial_admin_conversation_create","template_editorial_admin_conversation_delete","template_editorial_admin_conversation_public","template_editorial_admin_attachment_expired","template_editorial_admin_attachment_invalid","template_editorial_admin_conversation_index","template_editorial_admin_conversation_title","template_editorial_admin_ensure_private_dir","template-visual-builder-disposable-readback","template_editorial_admin_conversation_list","template_editorial_admin_conversation_load","template_editorial_admin_conversation_save","template_editorial_admin_delete_attachment","template_editorial_admin_detect_attachment","TEMPLATE_EDITORIAL_ADMIN_MAX_CONVERSATIONS","TEMPLATE_EDITORIAL_ADMIN_MAX_MESSAGE_CHARS","template_editorial_admin_normalize_history","TEMPLATE_MINI_FRAGMENT_BATCH_HTML_MISMATCH","TEMPLATE_MINI_FRAGMENT_COMPONENT_NOT_FOUND","template_editorial_admin_authorize_action","template_editorial_admin_conversation_key","template_editorial_admin_current_identity","template_editorial_admin_store_attachment","template_editorial_admin_upload_forbidden","template_editorial_admin_attachment_read","template_editorial_admin_rest_permission","template_editorial_admin_validate_action","TEMPLATE_MINI_FRAGMENT_CLI_HTML_MISMATCH","TEMPLATE_MINI_FRAGMENT_INVALID_COMPONENT","template-visual-builder-preview-contract","template_editorial_admin_attachment_key","TEMPLATE_EDITORIAL_ADMIN_ATTACHMENT_TTL","template_editorial_admin_cleanup_claims","template_editorial_admin_context_status","template_editorial_admin_execute_action","template_editorial_admin_get_attachment","TEMPLATE_EDITORIAL_ADMIN_MAX_FILE_BYTES","template_editorial_admin_recent_context","template_editorial_admin_too_many_files","template_editorial_admin_upload_missing","template_editorial_proposal_unavailable","TEMPLATE_ESC_TABLE_DEPENDENCY_CONTRACTS","TEMPLATE_MINI_FRAGMENT_RESULT_TOO_LARGE","TEMPLATE_EDITORIAL_ADMIN_AGENT_VERSION","template_editorial_admin_context_rules","template_editorial_admin_save_settings","template_editorial_admin_system_prompt","template_editorial_admin_upload_failed","TEMPLATE_ESC_TABLE_DEPENDENCY_METADATA","TEMPLATE_MINI_FRAGMENT_BATCH_TOO_LARGE","template-tailwind-base-transform-cache","template_editorial_admin_confirm_once","template_editorial_admin_store_action","TEMPLATE_GLOBAL_POSTCSS_CACHE_ENABLED","TEMPLATE_MINI_FRAGMENT_INPUT_OVERSIZE","template-editorial-admin-head-actions","template-visual-builder-save-readback","TemplateSignedStaticJsonManifestTests","TEMPLATE_BUILDER_LOCAL_INCLUDES_PASS","template_editorial_admin_draft_stamp","TEMPLATE_EDITORIAL_ADMIN_MAX_HISTORY","template_editorial_admin_render_page","template_editorial_admin_valid_token","template_filter_products_by_cat_slug","TEMPLATE_GLOBAL_POSTCSS_CACHE_BYPASS","TEMPLATE_GLOBAL_POSTCSS_CACHE_CONFIG","template_live_rewrite_catalog_images","TEMPLATE_MINI_FRAGMENT_INVALID_BATCH","TEMPLATE_MINI_FRAGMENT_INVALID_INPUT","TEMPLATE_MINI_FRAGMENT_MISSING_FILES","TEMPLATE_MINI_FRAGMENT_OUTPUT_UNSAFE","template-article-image-no-dimensions","template-editorial-admin-attachments","template-visual-builder-save-browser","template_editorial_admin_action_key","TEMPLATE_EDITORIAL_ADMIN_ACTION_TTL","template_editorial_admin_permission","template_editorial_document_invalid","TEMPLATE_GLOBAL_POSTCSS_CACHE_STATS","TEMPLATE_MINI_FRAGMENT_REASON_CODES","TEMPLATE_PUBLISHED_SITEMAP_REVISION","TEMPLATE_SEASONAL_SCHEDULER_ENABLED","template-chatbox-synthetic-evidence","TEMPLATE_COMPILE_PREFETCH_CONSUMED","TEMPLATE_EDITORIAL_ADMIN_MAX_FILES","template_editorial_document_failed","template_editorial_write_forbidden","TEMPLATE_IMAGE_DELTA_REMOTE_IMAGES","TEMPLATE_STATIC_DELTA_REMOTE_FILES","template_table_dependency_metadata","template-build-diagnostics-fixture","template-tailwind-css-transform-v1","template_agent_public_settings_v1","TEMPLATE_COMPILE_PREFETCH_ENABLED","TEMPLATE_COMPILE_PREFETCH_STARTED","template_editorial_action_invalid","TEMPLATE_EDITORIAL_ADMIN_AGENT_NS","template_editorial_admin_settings","TEMPLATE_EDITORIAL_AI_PRIVATE_DIR","TEMPLATE_EDITORIAL_AI_PUBLIC_ROOT","template_editorial_conversations_","template_editorial_history_failed","template_editorial_model_profiles","TEMPLATE_GENERIC_PRODUCT_MATERIAL","TEMPLATE_GLOBAL_POSTCSS_CACHE_DIR","template_live_last_publication_v2","TEMPLATE_MINI_FRAGMENT_ERROR_TYPE","TEMPLATE_VB_SAVE_READBACK_PREVIEW","template-approved-dispatch-bridge","template-editorial-admin-composer","template-editorial-admin-dropzone","template-editorial-admin-messages","template-editorial-admin-new-chat","template-tailwind-transform-cache","template_editorial_conversation_","template_editorial_draft_changed","template_editorial_files_invalid","template_editorial_token_claimed","template_editorial_token_expired","template_editorial_token_invalid","template_mini_ack_event_snapshot","TEMPLATE_MINI_JOURNAL_CAS_FAILED","template_mini_journal_incomplete","template-ai-launcher-position-v1","template-astro-production-deploy","template-editorial-admin-actions","template-editorial-admin-history","template-editorial-admin-sidebar","template-read-table-dependencies","template-seasonal-theme-disabled","template-table-dependency-result","template_agent_invalidate_cache","template_agent_model_priorities","template_editorial_global_rules","template_editorial_model_failed","TEMPLATE_MINI_CLI_BATCH_UPDATED","TEMPLATE_MINI_FRAGMENT_CLI_ARGS","TEMPLATE_VISUAL_BUILDER_BROWSER","template-article-image-skeleton","template-editorial-admin-status","template-esc-table-dependencies","template-visual-builder-browser","template_agent_admin_resources","template_agent_prompt_defaults","template_agent_public_branding","template_agent_public_settings","TEMPLATE_DEPLOY_REQUEST_DOMAIN","template_editorial_save_failed","template_editorial_user_rules_","TEMPLATE_STATIC_DELTA_PHP_UNIT","TEMPLATE_WP_UNZIP_READY_MARKER","template-agent-public-settings","template-article-image-shimmer","template-editorial-admin-agent","template-editorial-admin-input","template-editorial-admin-shell","template-remote-image-manifest","templateTailwindTransformCache","TEMPLATE_ASTRO_UNZIP_PROTOCOL","TEMPLATE_DEPLOY_SOURCE_BRANCH","TEMPLATE_DISALLOWED_DB_SHA256","template_editorial_admin_chat","TEMPLATE_EDITORIAL_AI_ENABLED","TEMPLATE_EDITORIAL_OPENAI_KEY","template_editorial_read_ooxml","TEMPLATE_ESC_TABLE_INSERTCODE","TEMPLATE_IMAGE_DELTA_PHP_UNIT","template_live_worker_state_v2","TEMPLATE_MINI_EVENTS_PHP_PASS","TEMPLATE_MINI_FRAGMENT_ENGINE","TEMPLATE_MINI_FRAGMENT_OUTPUT","TEMPLATE_VB_CMS_SAVE_READBACK","template-editorial-admin-file","template-editorial-admin-head","template-editorial-admin-main","template-editorial-admin-send","template-editorial-admin-wrap","template-mini-fragment-engine","template-sitemap-deploy-state","template-static-delta-package","template-wordpress-sitemap-ci","templateCompilePrefetchActive","template_agent_save_settings","template_editorial_admin_cut","TEMPLATE_EDITORIAL_AI_MODELS","template_editorial_forbidden","template_editorial_model_ask","template_editorial_no_models","template_full_build_finished","TEMPLATE_FULL_BUILD_WORKFLOW","template_mini_event_snapshot","TEMPLATE_MINI_FRAGMENT_INPUT","template-build-timing-result","template-builder-delete-mark","template-css-postcss-restore","template-dependency-table-id","template-editorial-admin-app","template-feature-fixtures-ci","template-image-delta-package","template-optional-modules-ci","template-wp-sitemap-fixtures","templateGlobalPostcssPlugins","template_agent_admin_render","template_agent_locale_valid","template_editorial_too_long","TEMPLATE_EXPECTED_DB_SHA256","template_live_build_enabled","TEMPLATE_LIVE_PHP_TEST_PASS","template_mini_read_raw_logs","TEMPLATE_PLAYWRIGHT_ORIGINS","template-agent-public-guard","template-deploy-contract-ci","template-security-wordpress","TEMPLATE_BUILD_CONCURRENCY","TEMPLATE_CSS_CACHE_ENABLED","template_diagnostic_helper","template_editorial_action_","template_editorial_cleanup","template_editorial_context","template_full_build_timing","TEMPLATE_ITEM_AJAX_BROWSER","TEMPLATE_MINI_FRAGMENT_CLI","template_mini_log_revision","TEMPLATE_PRODUCTION_SOURCE","template-build-diagnostics","template-builder-item-ajax","template-css-postcss-store","template-global-postcss-v1","template-prod-dot-cache-v2","template-production-deploy","template-read-build-timing","template-shared-playwright","template-source-regression","template-static-delta-test","template-visual-builder-ci","TEMPLATE_CSS_CACHE_BYPASS","TEMPLATE_DELETE_MARK_PASS","template_editorial_audit_","template_editorial_claim_","template_live_admin_check","TEMPLATE_LIVE_DIAGNOSTICS","TEMPLATE_MINI_CLI_FIXTURE","template_mini_decode_logs","template_mini_log_written","template_mini_public_save","TEMPLATE_MINI_STAGING_OFF","TEMPLATE_TENANT_ISOLATION","template-editorial-models","template-image-delta-test","template-php-live-release","template-tenant-isolation","TEMPLATE_CSS_CACHE_STATS","template_delta_safe_file","template_delta_safe_name","template_diagnostic_path","TEMPLATE_EDITORIAL_ADMIN","template_editorial_empty","TEMPLATE_EDITORIAL_MODEL","template_live_build_tick","template_live_configured","template_mini_event_logs","template_mini_record_log","template_static_eligible","template-chatbox-browser","template-mini-staging-ci","template-postcss-restore","template-seasonal-engine","template-seo-no-revision","template-vb-playwright-1","templateBuildConcurrency","TEMPLATE_AGENT_SETTINGS","TEMPLATE_CSS_CACHE_WRAP","template_editorial_att_","TEMPLATE_STAGING_COMMIT","TEMPLATE_STAGING_SOURCE","template_static_collect","template_static_restore","template-agent-material","template-editorial-test","template-postcss-shared","template-wp-php-release","TEMPLATE_AGENT_AI_MENU","template_agent_locales","TEMPLATE_CLIENT_ORIGIN","TEMPLATE_CSS_CACHE_DIR","template_delta_collect","template_delta_restore","TEMPLATE_DEPLOY_COMMIT","template_google_ads_id","template_live_snapshot","TEMPLATE_LIVE_WORK_DIR","template_mini_cas_logs","template-2026-12-26-v1","template-agent-icon-id","template-checkpoint-ci","template-live-manifest","template-manifest-test","template-mini-fragment","template-postcss-store","template-resumable-ftp","template-staging-build","template_agent_prompt","template_mini_log_key","TEMPLATE_MINI_STAGING","template_remote_unzip","TEMPLATE_STATIC_DELTA","template-agent-choose","template-agent-locale","template-agent-remove","template-agent-stream","template-editorial-ai","template-lftp-install","template-live-overlay","template-live-release","template-mini-compile","template-remote-unzip","template-static-delta","template-unzip-backup","templateSkeletonBound","TEMPLATE_CLIENT_HOST","TEMPLATE_IMAGE_DELTA","TEMPLATE_PHP_RELEASE","template_show_timing","template-astro-unzip","template-image-delta","template-live-mounts","template-mini-events","template-modules-235","template-php-release","template-unavailable","template-unzip-stage","templateLiveFilePath","template_agent_text","TEMPLATE_LIVE_BUILD","TEMPLATE_PHP_SOURCE","template_show_table","template-agent-icon","template-chatbox-ci","template-live-build","template-live-epoch","template-wp-sitemap","templateLiveOverlay","TEMPLATE_WP_ORIGIN","template-2-fixture","template-build-hub","template-editorial","template-live-test","template-hardlink","template-unzip-v2","template_staging","template-actions","template-example","template-release","template-sitemap","template-staging","template_ga4_id","template-spring","template-timing","templateLiveSsg","templateMiniSsg","TEMPLATE_MINI_","template-astro","template-unzip","template-live","template-mini","template-pine","template-php"]
TOKENS += ['TemplateCompilePrefetch','TEMPLATE_SSR_ENTRY_PATCH__','TemplateLiveManifest','TemplateLiveOverlay','templateLoadGoogleTags','templatePresetPixelsStarted','template_product_logs_lightweight','template_product_category_logs_lightweight','template_sample_is_disabled_by_default']
TOKENS.sort(key=len,reverse=True)
GENERIC = set(["template-columns","templateStr","templateThumb","template-autosaves-controller","template-revisions-controller","template-loader","template-structure","template-tag-functions","template-utils","template_redirect"])
ROOTS=('wp-content/mu-plugins/','wp-content/plugins/github-trigger/','wp-content/plugins/esc-table/','wp-content/plugins/esc-visual-builder/','wp-content/plugins/cloudflare-trigger/','wp-content/plugins/gitlocal/','wp-content/themes/vibe-code-theme/','tests/','docs/')
EXT={'.php','.js','.cjs','.mjs','.ts','.tsx','.astro','.html','.htm','.css','.scss','.md','.json','.yaml','.yml','.py','.sh','.txt','.csv','.ready','.svg','.config'}

def git(repo,*args):
    return subprocess.check_output(['git','-C',repo,*args]).decode().strip()

def mapped(t):
    if t.startswith('TEMPLATE'): return 'MUAVANG'+t[8:]
    if t.startswith('Template'): return 'MuaVang'+t[8:]
    if t.startswith('template') and len(t)>8 and t[8].isupper(): return 'muaVang'+t[8:]
    if t.startswith('template'): return 'muavang'+t[8:]
    raise ValueError(t)

MAP={t:mapped(t) for t in TOKENS}
# Whole tokens, including dynamically built prefix constants. Keep standard WordPress
# hooks, CSS grid-template-columns and actual HTML template elements untouched.
PAT=re.compile(r'(?:'+ '|'.join(re.escape(t) for t in TOKENS) +r')')
CUSTOM_PREFIX=re.compile(r'(?<![\w])(?:TEMPLATE_|template[-_](?=[*]))')
def project_text(s):
    s=PAT.sub(lambda m:MAP[m[0]],s)
    s=CUSTOM_PREFIX.sub(lambda m:m[0].replace('TEMPLATE','MUAVANG').replace('template','muavang'),s)
    # Capitalized legacy site identity / project namespace, distinct from generic lowercase vocabulary.
    s=re.sub(r'\bTemplate\b','MuaVang',s)
    s=re.sub(r'\bTEMPLATE\b','MUAVANG',s)
    return s

def eligible(repo,f):
    p=pathlib.PurePosixPath(f)
    if repo=='php' and '/' in f and not f.startswith(ROOTS): return False
    if repo=='astro' and f=='pnpm-lock.yaml': return False
    if any(x in p.parts for x in ('vendor','node_modules','libraries','fonts','i18n')): return False
    return p.suffix.lower() in EXT or p.name in ('.htaccess','.gitignore','.npmrc')

def rename_path(repo,f):
    if not eligible(repo,f): return f
    if f=='docs/esc-template-port-20261226.md': return 'docs/esc-baseline-port-20261226.md'
    if f=='src/lib/seo/templateSourceHygiene.test.ts': return 'src/lib/seo/muaVangSourceHygiene.test.ts'
    return '/'.join(re.sub(r'(?<![\w])template-(?=[\w])','muavang-',seg) if not any(seg==g or seg.startswith(g+'.') for g in GENERIC) else seg for seg in f.split('/'))

def special(repo,f,s):
    if repo=='actions' and f=='README.md':
        s=s.replace('muavang-astro/main','muavangcom-astro/main').replace('muavang-php/main','muavangcom-php/main')
        s += """\n## First deployment of Mua Vang source\n\nProvision the Mua Vang-only WordPress configuration and ENV_FILE before enabling deployment.\nProject-specific runtime variables/options use the MUAVANG prefix; common VCS/FTP/WooCommerce\nsettings and SOURCE_REPO_PAT retain their names. Deploy the PHP endpoint bundle first,\nthen invoke Build Website. Do not enable Live Build or AI until the tenant configuration and\nsource/deployment checks are complete. No CMS data or secret values were migrated with this source.\n"""
    # Preserve verifiable historical SHAs without mislabelling source repository URLs as Mua Vang.
    if repo=='actions' and f=='docs/muavang-initialization.md':
        s=re.sub(r'ngocnhanvo/template-(astro|php|actions)@', 'baseline commit ',s)
    if repo=='actions' and f=='docs/esc-template-port-20261226.md':
        s=s.replace('template.thegioihosting.io.vn is unavailable','the predecessor test installation was unavailable')
        s=re.sub(r'\[([^\]]+)\]\(https://github\.com/ngocnhanvo/template-actions/actions/runs/(\d+)\)',r'\1 (predecessor run \2)',s)
        s=s.replace('Final offline verification','Historical predecessor offline verification (not current Mua Vang evidence)')
    if repo=='actions' and f=='docs/template-modules-235.md':
        s=s.replace('https://github.com/ngocnhanvo/template-php/blob/master/docs/','https://github.com/ngocnhanvo/muavangcom-php/blob/main/docs/')
    if repo=='actions' and f=='harness/checkpoints/muavang-initialization.json':
        x=json.loads(s)
        for d in x['decisions']:
            d['reason']=re.sub(r'https://github\.com/ngocnhanvo/template-actions/actions/runs/(\d+)',r'predecessor run \1',d['reason'])
        s=json.dumps(x,ensure_ascii=False,indent=2)+'\n'
    if repo=='actions' and f=='.github/workflows/template-source-regression.yml':
        # The historical dump guard remains equally strong without using old filenames.
        s=s.replace('test ! -e source-php/esc-tool/template.sql.gz\n          test ! -e source-php/esc-tool/template02.sql.gz','test ! -e source-php/esc-tool')
    if repo=='astro' and f=='src/lib/seo/templateSourceHygiene.test.ts':
        s=s.replace('template reuse hygiene','Mua Vang source hygiene').replace('Portable template contracts','Mua Vang source contracts')
    if repo=='astro' and f=='.template-config.json':
        x=json.loads(s);x['slug']='muavangcom-astro';s=json.dumps(x,indent=2)+'\n'
    return s

def transform(repo):
    if git(repo,'rev-parse','HEAD')!=BASES[repo]: raise RuntimeError('base changed: '+repo)
    base=pathlib.Path(repo)
    files=git(repo,'ls-files','-z').split('\0')
    changed=[]; renamed=[]; observed=collections.Counter(); leftovers=collections.Counter()
    for f in files:
        if not f or not eligible(repo,f):continue
        p=base/f
        if p.is_symlink() or p.stat().st_size>2500000: continue
        try: original=p.read_bytes().decode('utf-8')
        except UnicodeError:continue
        for m in PAT.finditer(original):observed[m[0]]+=1
        s=project_text(special(repo,f,original))
        dest=rename_path(repo,f)
        for m in PAT.finditer(s):leftovers[m[0]]+=1
        if s!=original:
            p.write_bytes(s.encode('utf-8'));changed.append(f)
        if dest!=f:
            dst=base/dest
            if dst.exists(): raise RuntimeError('rename collision '+dest)
            dst.parent.mkdir(parents=True,exist_ok=True);p.rename(dst);renamed.append((f,dest))
    if leftovers: raise RuntimeError(repo+' remaining project identifiers '+str(leftovers))
    print(repo,'SOURCE_FILES',len(files),'CHANGED_CONTENT',len(changed),'RENAMED_PATHS',len(renamed),'IDENTIFIERS',len(observed),flush=True)
    for a,b in renamed: print(repo,'RENAME',a,'->',b)
    # Save only path metadata for subsequent lint and test steps.
    pathlib.Path(repo+'-identity-changes.json').write_text(json.dumps({'changed':changed,'renamed':renamed}))
    # Never allow changes outside explicit first-party scope.
    git(repo,'add','-A')
    paths=git(repo,'diff','--cached','--name-only','--no-renames','-z').split('\0')
    if any(p and not eligible(repo,p) for p in paths): raise RuntimeError('out-of-scope changes '+repo)
    return len(changed),len(renamed)

assert project_text('template_redirect grid-template-columns <template> get_template_directory templateStr')=='template_redirect grid-template-columns <template> get_template_directory templateStr'
assert project_text('TEMPLATE_LIVE_BUILD template-mini.php Template\\BuildDiagnostics templateMiniSsg')=='MUAVANG_LIVE_BUILD muavang-mini.php MuaVang\\BuildDiagnostics muaVangMiniSsg'
assert rename_path('php','wp-admin/includes/template.php')=='wp-admin/includes/template.php'
assert rename_path('php','wp-content/mu-plugins/template-mini/journal.php')=='wp-content/mu-plugins/muavang-mini/journal.php'
assert rename_path('astro','vitest.template-mini.config.ts')=='vitest.muavang-mini.config.ts'
assert project_text('Window.TemplateLiveOverlay wp_ajax_template_full_build_timing')=='Window.MuaVangLiveOverlay wp_ajax_muavang_full_build_timing'
for repo in BASES: transform(repo)
print('MUA_VANG_SOURCE_IDENTITY_TRANSFORM_PASS',flush=True)
