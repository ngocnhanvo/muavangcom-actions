<?php
// Offline native CMS fixtures; no database, hosting, or network access.
define('ABSPATH', __DIR__ . '/');
function add_action(...$args) {}
function get_option($key,$default=false) { return $key==='wpseo_taxonomy_meta' ? ['product_cat'=>[109=>['wpseo_noindex'=>'noindex']]] : $default; }
function get_site_domain() { return 'example.test'; }
function untrailingslashit($value) { return rtrim($value,'/'); }
function apply_filters($hook,$value) { return $value; }
function is_wp_error($x) { return false; }
function taxonomy_exists($x) { return $x === 'product_cat'; }
function post_type_exists($x) { return in_array($x,['page','post','product'],true); }
$rows = [
 1=>['page','homepage','publish','','home','HomePage','vi',0,''],
 2=>['page','home','publish','','home','HomePage','en',1,''],
 3=>['page','about','publish','','about','PublicPage','vi',0,''],
 4=>['page','products','publish','','ssr-products','ProductsSSRPage','en',0,''],
 5=>['page','san-pham','publish','','ssr-products','ProductsSSRPage','vi',0,''],
 6=>['page','news','publish','','ssr-posts','PostsPage','en',0,''],
 7=>['page','cart','publish','','ssr-cart','CartPage','en',0,''],
 8=>['page','orders','publish','','orderhistory','OrderHistoryPage','en',0,''],
 9=>['page','reset','publish','','resetpass','ResetPassPage','en',0,''],
 10=>['page','private','private','','about','PublicPage','vi',0,''],
 11=>['page','draft','draft','','about','PublicPage','vi',0,''],
 12=>['page','protected','publish','protected','about','PublicPage','vi',0,''],
 13=>['page','noindex','publish','','about','PublicPage','vi',0,'1'],
 14=>['page','legacy','publish','','products','ProductsPage','vi',0,''],
 15=>['post','news-detail','publish','','ssr-post','PostDetails','en',0,''],
 16=>['post','unbound-post','publish','','','','en',0,''],
 17=>['product','seed-en','publish','','','','en',0,''],
 18=>['product','hat-vi','publish','','','','vi',0,''],
 19=>['product','missing-language','publish','','','','',0,''],
 20=>['product','unbound-language','publish','','','','jp',0,''],
 21=>['product','hidden-seed','publish','','','','vi',0,'1'],
 22=>['product','draft-product','draft','','','','vi',0,''],
 23=>['post','noindex-post','publish','','ssr-post','PostDetails','en',0,'1'],
 24=>['page','checkout','publish','','ssr-checkout','CheckoutPage','en',0,''],
 25=>['page','missing-language-page','publish','','about','PublicPage','',0,''],
 26=>['page','legacy-home','publish','','','HomePage','vi',0,''],
];
function get_posts($q) {global $rows;return array_keys(array_filter($rows,fn($x)=>$x[0]===$q['post_type']&&$x[2]===$q['post_status']));}
function get_post_field($field,$id) {global $rows;return $rows[$id][['post_name'=>1,'post_password'=>3,'post_status'=>2][$field]]??'';}
function get_post_meta($id,$key,$single=true) {global $rows;return $rows[$id][['key'=>4,'action'=>5,'product_lang'=>6,'origin_page_id'=>7,'_yoast_wpseo_meta-robots-noindex'=>8][$key]]??'';}
function get_terms($query) {
 return array_map(fn($x)=>(object)['term_id'=>$x[0],'slug'=>$x[1],'parent'=>$x[2]], [
  [101,'san-pham',0],[102,'products',0],[103,'hat-giong',101],[104,'corn',103],
  [105,'seeds',102],[106,'sweet-corn',105],[107,'orphan',999],[108,'uncategorized',0],
  [109,'noindex-category',102],[110,'cycle-a',111],[111,'cycle-b',110],
 ]);
}
class WPSEO_Taxonomy_Meta {
 public static function get_term_meta($id,$taxonomy,$key) {return $id===109?'noindex':'index';}
}
require ($argv[1] ?? __DIR__.'/../wp-content/mu-plugins/esc-seo-files.php');
$base='https://example.test';
$settings=esc_seo_files_defaults();
$expected=['/','/about/','/home/','/news','/news-detail','/products','/products/seed-en','/products/seeds','/products/sweet-corn','/san-pham','/san-pham/corn','/san-pham/hat-giong','/san-pham/hat-vi'];
function assert_urls($sitemap,$expected) {
 $actual=array_map(fn($u)=>substr($u,strlen('https://example.test')),$sitemap['urls']);sort($actual);sort($expected);
 if ($actual!==$expected) {fwrite(STDERR,'SITEMAP_URLS_MISMATCH expected='.json_encode($expected).' actual='.json_encode($actual).PHP_EOL);exit(42);}
 if ($sitemap['count']!==count($actual)||substr_count($sitemap['xml'],'<loc>')!==count($actual)) throw new RuntimeException('XML and counts differ');
}
assert_urls(esc_seo_files_public_sitemap($settings,$base),$expected);
$settings['sitemap_extra']="/about\n/new-resource";
$settings['sitemap_exclude']="/san-pham/hat-giong/\n/news";
$expected=array_values(array_diff($expected,['/san-pham/hat-giong','/news']));$expected[]='/new-resource';
assert_urls(esc_seo_files_public_sitemap($settings,$base),$expected);
$settings['sitemap_mode']='manual';
$settings['sitemap_manual']='<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://legacy.example/</loc></url><url><loc>https://legacy.example/some-page</loc></url></urlset>';
assert_urls(esc_seo_files_public_sitemap($settings,$base),['/','/some-page']);
echo "SITEMAP_NATIVE_CONTRACT_PASS\n";
