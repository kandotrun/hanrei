export const SEARCH_SUPREME_HTML = `<!DOCTYPE html>
<html lang="ja">
<body>
  <div class="search-result">
    <div class="paging-parts1">
      <select class="form-control select-auto" name="sort">
        <option value="1" selected>裁判年月日降順</option>
        <option value="2">裁判年月日昇順</option>
        <option value="3">裁判所建制順</option>
      </select>
    </div>
    <div class="paging-parts2">
      <p>11件中 1～11件を表示</p>
    </div>
  </div>
  <div class="module-sub-page-parts-table">
    <table class="module-sub-page-fixed-table search-result-table">
      <tbody>
        <tr>
          <th>
            <a href="./../89597/detail2/index.html" target="_self" rel="noopener noreferrer">最高裁判例</a>
          </th>
          <td>
            <p>
              平成30(受)1412
              発信者情報開示請求事件
            </p>
            <p>
              令和2年7月21日
              最高裁判所第三小法廷
              判決
              棄却
              知的財産高等裁判所  平成28(ネ)10101
            </p>
            <p></p>
          </td>
          <td class="file-col">
            <p><a href="./../../assets/hanrei/hanrei-pdf-89597.pdf" target="_blank">全文<i class="icon-pdf"></i></a></p>
          </td>
        </tr>
        <tr>
          <th>
            <a href="./../81906/detail2/index.html" target="_self" rel="noopener noreferrer">最高裁判例</a>
          </th>
          <td>
            <p>
              平成22(受)1884
              著作権侵害差止等請求事件
            </p>
            <p>
              平成24年1月17日
              最高裁判所第三小法廷
              判決
              破棄差戻
              知的財産高等裁判所  平成21(ネ)10050
            </p>
          </td>
          <td class="file-col">
            <p><a href="./../../assets/hanrei/hanrei-pdf-81906.pdf" target="_blank">全文<i class="icon-pdf"></i></a></p>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</body>
</html>`;

export const SEARCH_IP_RECENT_HTML = `<!DOCTYPE html>
<html lang="ja">
<body>
  <div class="search-result">
    <div class="paging-parts2">
      <p>54件中 1～30件を表示</p>
    </div>
  </div>
  <table class="module-sub-page-fixed-table search-result-table">
    <tbody>
      <tr>
        <th>
          <a href="./../97608/detail8/index.html" target="_self" rel="noopener noreferrer">知財高裁裁判例</a>
        </th>
        <td>
          <p>
            令和8(行ケ)10015
            審決取消請求事件
          </p>
          <p>
            令和8年12月2日
            知的財産高等裁判所
            4部
            判決
            請求棄却
          </p>
          <p>
            特許権
            神経系障害を治療するためのレボキセチンを含む組成物
            行政訴訟
            審決(拒絶)取消
          </p>
          <p>
            進歩性(相違点の判断)
          </p>
        </td>
        <td class="file-col">
          <p><a href="./../../assets/hanrei/hanrei-pdf-97608.pdf" target="_blank">全文<i class="icon-pdf"></i></a></p>
        </td>
      </tr>
    </tbody>
  </table>
</body>
</html>`;

export const SEARCH_TOO_MANY_HTML = `<!DOCTYPE html>
<html lang="ja">
<body>
  <!--  %_d3c9f6br/>上限2000件  件数取得用全文検索：2486件 -->
  <ul class="errorMessage">
    <li><span>検索結果が2000件を超えました。「全文検索」欄の検索語を追加・変更してください。<br/>（※上のタブを切り替えることで裁判所や事件の種類を絞り込んだ検索を行うこともできます。）</span></li>
  </ul>
</body>
</html>`;

export const SEARCH_EMPTY_HTML = `<!DOCTYPE html>
<html lang="ja">
<body>
  <div class="module-sub-page-parts-default">
    <p>該当する裁判例がありませんでした。</p>
  </div>
</body>
</html>`;

export const DETAIL2_HTML = `<!DOCTYPE html>
<html lang="ja">
<head><title>裁判例結果詳細 | 裁判所</title></head>
<body>
  <dl>
    <dt>事件番号</dt>
    <dd><p>平成30(受)1412</p></dd>
  </dl>
  <dl>
    <dt>事件名</dt>
    <dd><p>発信者情報開示請求事件</p></dd>
  </dl>
  <dl>
    <dt>裁判年月日</dt>
    <dd><p>令和2年7月21日</p></dd>
  </dl>
  <dl>
    <dt>法廷名</dt>
    <dd><p>最高裁判所第三小法廷</p></dd>
  </dl>
  <dl>
    <dt>裁判種別</dt>
    <dd><p>判決</p></dd>
  </dl>
  <dl>
    <dt>結果</dt>
    <dd><p>棄却</p></dd>
  </dl>
  <dl>
    <dt>判例集等巻・号・頁</dt>
    <dd><p>民集 第74巻4号1407頁</p></dd>
  </dl>
  <dl>
    <dt>原審裁判所名</dt>
    <dd><p>知的財産高等裁判所</p></dd>
  </dl>
  <dl>
    <dt>原審事件番号</dt>
    <dd><p>平成28(ネ)10101</p></dd>
  </dl>
  <dl>
    <dt>原審裁判年月日</dt>
    <dd><p>平成30年4月25日</p></dd>
  </dl>
  <dl>
    <dt>判示事項</dt>
    <dd><p style="white-space: pre-line;">１　著作権法１９条１項の「著作物の公衆への提供若しくは提示」の意義
２　リツイートによる氏名表示権侵害の成否</p></dd>
  </dl>
  <dl>
    <dt>裁判要旨</dt>
    <dd><p style="white-space: pre-line;">１　著作権法１９条１項の「著作物の公衆への提供若しくは提示」は，同法２１条から２７条までに規定する権利に係る著作物の利用によることを要しない。
２　他人の著作物である写真の画像の著作者名表示部分が切除された形で表示された場合，氏名表示権侵害が成立する。</p></dd>
  </dl>
  <dl>
    <dt>参照法条</dt>
    <dd><p>著作権法19条1項，著作権法21条，プロバイダ責任制限法4条1項</p></dd>
  </dl>
  <dl>
    <dt>全文</dt>
    <dd>
      <p><a href="./../../../assets/hanrei/hanrei-pdf-89597.pdf" target="_blank">全文<i class="icon-pdf"></i></a></p>
    </dd>
  </dl>
</body>
</html>`;

export const DETAIL8_HTML = `<!DOCTYPE html>
<html lang="ja">
<head><title>裁判例結果詳細 | 知的財産高等裁判所</title></head>
<body>
  <dl><dt>事件番号</dt><dd><p>令和8(行ケ)10015</p></dd></dl>
  <dl><dt>事件名</dt><dd><p>審決取消請求事件</p></dd></dl>
  <dl><dt>事件種別</dt><dd><p>審決取消訴訟</p></dd></dl>
  <dl><dt>発明等の名称等</dt><dd><p>神経系障害を治療するためのレボキセチンを含む組成物</p></dd></dl>
  <dl><dt>判決結果</dt><dd><p>請求棄却</p></dd></dl>
  <dl><dt>裁判年月日</dt><dd><p>令和8年12月2日</p></dd></dl>
  <dl><dt>裁判所名</dt><dd><p>知的財産高等裁判所</p></dd></dl>
  <dl><dt>部名</dt><dd><p>４部</p></dd></dl>
  <dl><dt>主な争点</dt><dd><p>進歩性（相違点の判断）</p></dd></dl>
  <dl><dt>上告審の結果</dt><dd><p>&thinsp;</p></dd></dl>
  <dl><dt>権利種別</dt><dd><p>特許権</p></dd></dl>
  <dl><dt>全文</dt><dd><p><a href="./../../../assets/hanrei/hanrei-pdf-97608.pdf" target="_blank">全文</a></p></dd></dl>
</body>
</html>`;

export const DETAIL_MULTILINE_META_HTML = `<!DOCTYPE html>
<html lang="ja">
<body>
  <dl><dt>事件番号</dt><dd><p>令和5(受)100</p></dd></dl>
  <dl><dt>事件名</dt><dd><p>損害賠償等\n請求事件</p></dd></dl>
  <dl><dt>裁判年月日</dt><dd><p>令和6年3月15日</p></dd></dl>
  <dl><dt>裁判所名</dt><dd><p>福岡高等裁判所\n第1民事部</p></dd></dl>
  <dl><dt>裁判種別</dt><dd><p>判決</p></dd></dl>
  <dl><dt>結果</dt><dd><p>棄却</p></dd></dl>
  <dl><dt>原審裁判所名</dt><dd><p>福岡地方裁判所<br/>小倉支部</p></dd></dl>
  <dl><dt>原審事件番号</dt><dd><p>令和3(ワ)200</p></dd></dl>
  <dl><dt>原審裁判年月日</dt><dd><p>令和5年1月20日</p></dd></dl>
  <dl><dt>判示事項</dt><dd><p>１　第1の論点\n２　第2の論点</p></dd></dl>
  <dl><dt>裁判要旨</dt><dd><p>１　要旨1<br/>２　要旨2</p></dd></dl>
  <dl><dt>参照法条</dt><dd><p>民法709条\n民法715条</p></dd></dl>
  <dl><dt>全文</dt><dd><p><a href="./../../../assets/hanrei/hanrei-pdf-99001.pdf">全文</a></p></dd></dl>
</body>
</html>`;

export function buildManySearchResultsHtml(count: number): string {
  const rows = Array.from({ length: count }, (_, idx) => {
    const id = 90000 + idx;
    return `<tr>
      <th><a href="./../${id}/detail2/index.html">最高裁判例</a></th>
      <td>
        <p>令和6(受)${idx + 1}\nテスト事件${idx + 1}</p>
        <p>令和6年4月${(idx % 28) + 1}日\n最高裁判所第一小法廷\n判決</p>
      </td>
      <td class="file-col"><p><a href="./../../assets/hanrei/hanrei-pdf-${id}.pdf">全文</a></p></td>
    </tr>`;
  }).join("\n");

  return `<!DOCTYPE html>
<html lang="ja">
<body>
  <div class="paging-parts2"><p>${count}件中 1～${count}件を表示</p></div>
  <table class="search-result-table"><tbody>${rows}</tbody></table>
</body>
</html>`;
}
