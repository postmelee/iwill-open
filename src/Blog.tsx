export const postPath='blog/may-my-words-reach-you';
export const postTitle='마음이 닿기를';
export const postParagraphs=['지금의 마음을 글로 남기고, 시간이 지나면 다시 읽어 보세요.'];
export const englishPostTitle='May These Words Reach You';
export const englishPostParagraphs=['Write down how you feel today and return to it later.'];
export function Blog({en,route}:{en:boolean;route:string}){
 const L=(ko:string,english:string)=>en?english:ko;
 const title=en?englishPostTitle:postTitle, paragraphs=en?englishPostParagraphs:postParagraphs;
 const author=L('이태규','Taegyu Lee'), language=en?'en':'ko';
 const category=L('프로젝트 이야기','Project stories');
 const categoryPath='blog/topics/project-stories';
 const list=<ul className="writing-list"><li><a href={'#'+postPath}><span className="article-date"><time dateTime="2026-10-21">2026 · 10</time></span><span className="writing-title" lang={language}>{title}</span></a></li></ul>;
 const meta=<p className="article-meta"><time dateTime="2026-10-21">{L('2026년 10월 21일','October 21, 2026')}</time><span><span aria-hidden="true">· </span>{L('1분 읽기','1 min read')}</span><span lang={language}><span aria-hidden="true">· </span>{author}</span></p>;
 if(route===postPath)return <div className="blog-article article-body"><p className="crumb"><a href="#blog">← {L('전체 글','All posts')}</a></p><article lang={language}><header className="article-header"><h1>{title}</h1>{meta}</header>{paragraphs.map((p,i)=><p className="post-paragraph" key={i}>{p}</p>)}<p className="post-signature">{author}<br/><time dateTime="2026-10-21">{L('2026.10.21','October 21, 2026')}</time></p><div className="article-categories" aria-label={L('글 카테고리','Article categories')}><a href={'#'+categoryPath}>{category}</a></div></article></div>;
 if(route==='blog/topics')return <><p className="crumb"><a href="#blog">← {L('블로그','Blog')}</a></p><h1>{L('카테고리','Topics')}</h1><p><a href={'#'+categoryPath}>{category}</a></p></>;
 if(route==='blog/writing'||route===categoryPath)return <><p className="crumb"><a href="#blog">← {L('블로그','Blog')}</a></p><h1>{route===categoryPath?category:L('모든 글','Writing')}</h1>{list}</>;
 if(route!=='blog')return <><h1>{L('글을 찾을 수 없습니다.','Post not found.')}</h1><a href="#blog">{L('블로그로 돌아가기','Back to blog')}</a></>;
 return <><h1>{L('블로그','Blog')}</h1><p className="page-intro">{L('iwill을 만드는 과정과 그 안에 담긴 생각들.','Stories and thoughts behind iwill.')}</p><div className="blog-index"><section id="blog-latest"><h2><a href={'#'+postPath}>{L('최근 글','Latest')}</a></h2><article className="latest-item"><h3><a className="latest-link" href={'#'+postPath} lang={language}>{title}</a></h3>{meta}<p className="latest-summary">{L('이야기들이 오래오래 남아 꼭 전달되기를 희망하는 마음으로 프로젝트를 시작했습니다.','I began this project hoping that our stories would endure and reach the people they were meant for.')} <span className="keep-reading">{L('계속 읽기','Keep reading')} →</span></p></article></section><section id="blog-topics"><h2><a href="#blog/topics">{L('카테고리','Topics')}</a></h2><p><a href={'#'+categoryPath}>{category}</a></p></section><section id="blog-writing"><h2><a href="#blog/writing">{L('모든 글','Writing')}</a></h2>{list}</section></div></>;
}
