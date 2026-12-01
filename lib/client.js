window.__ModuleLoader__.load({
	id: "dsh-buzbuzz",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let react = require("react");
		//#region src/client/logo.ts
		/**
		* BuzBuzz Logo（左边栏入口、插件详情用）。
		* 路径原样取自 BuzBuzz 网页端 frontend/src/components/Icons.tsx 的 IconLogo（Figma 导出），外面加品牌色圆角底。
		* 不要手改路径。
		*/
		const DOTS = [[
			29.5,
			11,
			1.5
		], [
			35.5,
			9.8,
			1.5
		]];
		const PATHS = [
			"M21.82399728978813 29.632634148107467 17.90148066605188 29.289458411038563Q17.052185772073273 29.215154735824985 16.722149398585422 28.802495659439078Q16.392113025097572 28.38983658305317 16.46488466577067 27.558052924001956L17.30903569757855 17.909362479007882Q17.383339372792133 17.060067585029273 17.788008848984585 16.720509576807483Q18.192678325177038 16.380951568585694 19.024461984228253 16.453723209258786L23.183380279484318 16.817581412624257Q24.102720113172502 16.89801322599978 24.76694443336401 17.070819582836556Q25.431168753555514 17.243625939673336 25.93691877984204 17.614310839314953Q26.368464352576744 17.9255678787422 26.682303230788076 18.37210039907753Q26.996142108999408 18.818632919412863 27.135964082698067 19.338167286250545Q27.275786056396726 19.857701653088224 27.22676095110117 20.41806117076483Q27.05823715164769 22.344297012778167 25.05386754806956 23.06884619462178Q27.51376740621562 24.095741992382155 27.31000681233096 26.424736237725554Q27.21578668809106 27.50167718576028 26.588730086759206 28.315846417909118Q25.96167348542735 29.130015650057956 24.98881960511035 29.459565822935705Q24.380744751475845 29.653399954812933 23.610196833526413 29.687446053134302Q22.83964891557698 29.721492151455667 21.82399728978813 29.632634148107467ZM22.13005094851505 23.915874799295384 19.42456515223268 23.67917546279027 19.096709760568636 27.426579737252577 21.889751731487976 27.670939246460122Q24.52519258806077 27.901510444803293 24.691418335703517 26.001541455181048Q24.7764462527005 25.029667916710686 24.13180895404429 24.532137696446874Q23.48717165538808 24.034607476183062 22.13005094851505 23.915874799295384ZM19.87804737621659 18.495849924281657 19.58772683079446 21.814228943022812 21.96925478092004 22.02258564052893Q22.9411283193904 22.107613557525916 23.486929538619172 21.970089635637986Q24.032730757847947 21.832565713750057 24.358105535630592 21.340496836039712Q24.609168697573228 20.99191133432052 24.64900159562587 20.536619226208273Q24.73402951262285 19.56474568773791 24.07029536335466 19.184650285963766Q23.406561214086473 18.80455488418962 21.988151184967563 18.680460086410243Z",
			"M35.38019755935175 29.680528039654188 35.407008163810254 29.37408142842479Q34.93048983733404 29.879394864932095 34.425513768944185 30.205765865814243Q33.92053770055434 30.532136866696387 33.34447482883775 30.66260191940662Q32.76841195712116 30.793066972116847 32.05045132509801 30.730253555956914Q31.183645196192003 30.654417846202847 30.52773593337176 30.23530517447719Q29.871826670551513 29.81619250275153 29.550488363070045 29.152849302744894Q29.170595374932645 28.35204370262086 29.29545618998227 26.924878056038253L29.709871533183783 22.188089008178185Q29.772684949343716 21.47012837615503 30.127666494945352 21.1438685078743Q30.482648040546984 20.817608639593566 31.016740705832497 20.864335693078395Q31.559588988581712 20.911828763833462 31.86089574412223 21.299917736114278Q32.16220249966275 21.688006708395093 32.10015510077306 22.397211722954548L31.76540555367683 26.22341655459013Q31.692633913003736 27.055200213641342 31.783315678492208 27.632193816373686Q31.87399744398068 28.209187419106033 32.20939593836023 28.56055717324606Q32.544794432739785 28.911926927386087 33.16644327266227 28.966314153573347Q33.77058087765736 29.01916934522012 34.33608025102284 28.706916082693375Q34.901579624388326 28.394662820166626 35.197294053207884 27.83824055112943Q35.443102256547014 27.348033135450596 35.59324164151466 25.631932112565988L35.84755937523536 22.72506711461859Q35.90960677412505 22.015862100059135 36.2737269458255 21.685990440316793Q36.63784711752596 21.356118780574455 37.17193978281148 21.402845834059285Q37.70603244809699 21.449572887544115 37.998966594808934 21.832518033822836Q38.29190074152088 22.21546318010156 38.22908732536094 22.93342381212471L37.62316766459866 29.859117225909024Q37.5634183175197 30.542055388077387 37.222719224018974 30.85633085606794Q36.88202013051826 31.170606324058493 36.39170555255122 31.127709356924882Q35.90139097458419 31.084812389791267 35.61283463660409 30.702250252147667Q35.324278298624 30.319688114504068 35.38019755935175 29.680528039654188Z",
			"M46.99238084301322 25.023507943705745 42.186368457098844 29.534889470790816 46.87062380017673 29.94470871037087Q47.43973893531704 29.99449983293667 47.70531078487662 30.286824735497447Q47.97088263443621 30.57914963805823 47.93411380546454 30.999419276315685Q47.898877011033356 31.402177679645746 47.59210494262615 31.631195024810058Q47.28533287421895 31.86021236997437 46.70746212161495 31.809655230138326L40.228305198479184 31.24280245015844Q39.54536703631082 31.183053103079477 39.23432035114675 30.85587044440942Q38.923273665982684 30.528687785739365 38.968468684927025 30.012106355381242Q38.995279289385536 29.70565974415185 39.25887457399898 29.41551779048717Q39.52246985861243 29.12537583682249 40.33946898369977 28.35870364574194Q41.2040762824568 27.55208345369412 41.90966156492822 26.899180708497532Q42.61524684739964 26.24627796330094 43.22085496516469 25.67726602013562Q43.826463082929735 25.108254076970297 44.227356053915074 24.711018537964232Q44.62824902490041 24.313782998958168 44.87395006595134 24.02648681948485L41.319169375690365 23.71548380776616Q40.583697508739824 23.65113835706574 40.2186962168545 23.486865352489833Q39.853694924969176 23.322592347913925 39.90272003026473 22.762232830237316Q39.938722841966154 22.350718809443556 40.244728893103115 22.130457081742943Q40.55073494424008 21.91019535404233 41.07607199206189 21.956156390256915L46.5658441417999 22.43644921869933Q47.327582861141536 22.50309272121048 47.71518563281225 22.761980769601056Q48.10278840448296 23.020868817991634 48.05223126464692 23.598739570595633Q48.03537888470157 23.79136315479697 47.93857692167758 23.99022600976166Q47.841774958653595 24.18908886472635 47.73397290749928 24.31199693670913Q47.62617085634497 24.43490500869191 47.4433447532245 24.608596456026778Q47.26051865010403 24.782287903361645 46.99238084301322 25.023507943705745Z",
			"M18.198744285877687 51.73037244266816 14.27622766214144 52.07354817973707Q13.426932768162834 52.147851854950645 13.030252892163833 51.798772211994915Q12.633573016164835 51.449692569039186 12.560801375491742 50.617908909987975L11.716650343683858 40.9692184649939Q11.642346668470278 40.11992357101529 11.981904676692068 39.71525409482284Q12.32146268491386 39.310584618630386 13.153246343965073 39.23781297795729L17.312164639221137 38.87395477459182Q18.23150447290932 38.7935229612163 18.915645242127148 38.84836265843564Q19.599786011344978 38.90320235565498 20.162221315629488 39.18043314832694Q20.641259959119267 39.41202439164891 21.027870478003692 39.79727553036479Q21.414480996888116 40.18252666908067 21.64239495666473 40.66988831056815Q21.870308916441346 41.15724995205562 21.919334021736905 41.717609469732224Q22.087857821190383 43.643845311745565 20.239755740741842 44.705442092496135Q22.840602776612634 45.289579908056005 23.044363370497297 47.6185741533994Q23.138583494737198 48.695515101434125 22.66243229564323 49.60620250963359Q22.186281096549266 50.51688991783306 21.285432839635114 51.01036778654283Q20.720254953134223 51.30684823263263 19.96732543240038 51.4741813359763Q19.21439591166654 51.64151443931996 18.198744285877687 51.73037244266816ZM17.507443458748103 46.047317853746776 14.801957662465737 46.28401719025189 15.129813054129778 50.0314214647142 17.922855025049117 49.78706195550665Q20.55829588162191 49.55649075716348 20.392070133979157 47.656521767541236Q20.307042216982175 46.68464822907087 19.585803191301657 46.30661670296499Q18.864564165621136 45.928585176859094 17.507443458748103 46.047317853746776ZM14.348475438481827 41.100691651743276 14.63879598390396 44.41907067048443 17.020323934029538 44.21071397297831Q17.992197472499903 44.125686055981326 18.505825966378467 43.89547404439398Q19.019454460257027 43.66526203280664 19.25443920015099 43.124168049800744Q19.441156911393204 42.73728168456939 19.401324013340563 42.28198957645715Q19.31629609634358 41.31011603798678 18.596642686347646 41.05105136491105Q17.87698927635171 40.79198669183531 16.458579247232798 40.91608148961469Z",
			"M31.557312099718594 49.42352924548763 31.530501495260086 49.11708263425823Q31.148969310294007 49.697465763249355 30.708338692604578 50.106566629317754Q30.26770807491515 50.515667495386154 29.723051911278525 50.7441827586875Q29.178395747641904 50.97269802198885 28.46043511561875 51.03551143814878Q27.59362898671275 51.11134714790285 26.874906307732573 50.812499187605354Q26.15618362875239 50.51365122730786 25.72453883435592 49.91618551254213Q25.211358841196223 49.19351367398289 25.0864980261466 47.766348027400284L24.67208268294509 43.02955897954021Q24.609269266785155 42.31159834751706 24.902203413497098 41.92865320123834Q25.19513756020904 41.54570805495962 25.729230225494558 41.49898100147479Q26.27207850824377 41.451487930719715 26.636198679944222 41.78135959046206Q27.000318851644675 42.1112312502044 27.062366250534364 42.82043626476385L27.397115797630594 46.646641096399435Q27.469887438303687 47.478424755450646 27.65938543165352 48.03090580553521Q27.84888342500335 48.58338685561978 28.240201180110645 48.871177176329624Q28.631518935217944 49.15896749703948 29.25316777514043 49.10458027085222Q29.85730538013552 49.05172507920545 30.35999133734107 48.64601770970904Q30.86267729454662 48.24031034021264 31.05727744369409 47.64099110404183Q31.214227643685025 47.115546893931814 31.064088258717376 45.399445871047206L30.809770524996672 42.49258087309981Q30.747723126106983 41.78337585854035 31.0490298816475 41.39528688625954Q31.35033663718802 41.00719791397872 31.884429302473535 40.9604708604939Q32.41852196775905 40.91374380700907 32.77350351336068 41.2400036752898Q33.12848505896232 41.566263543570535 33.19129847512225 42.284224175593685L33.797218135884535 49.209917589378Q33.8569674829635 49.892855751546364 33.576017736541736 50.26151844572418Q33.295067990119975 50.63018113990199 32.80475341215294 50.6730781070356Q32.31443883418591 50.715975074169215 31.96383509731612 50.38933219725336Q31.61323136044634 50.062689320337505 31.557312099718594 49.42352924548763Z",
			"M42.18439717384746 42.82082528312175 38.23479209606485 48.0982240804499 42.91904743914274 47.68840484086985Q43.48816257428304 47.63861371830405 43.80046147732745 47.880381481028785Q44.11276038037187 48.12214924375352 44.14952920934354 48.54241888201098Q44.18476600377472 48.94517728534104 43.92242293704162 49.22398575307115Q43.660079870308515 49.50279422080126 43.082209117704515 49.55335136063731L36.60305219456875 50.1202041406172Q35.920114032400384 50.17995348769615 35.556978172859786 49.91175415883482Q35.19384231331919 49.64355482997348 35.14864729437485 49.12697339961536Q35.121836689916336 48.82052678838596 35.33104474834252 48.489019902128156Q35.54025280676871 48.15751301587035 36.21170865050986 47.26061788884847Q36.923112495218284 46.3161145881569 37.50460297991032 45.550607304234575Q38.08609346460236 44.78510002031225 38.58369314726313 44.1195699010963Q39.0812928299239 43.45403978188035 39.40711610842541 42.99322480944411Q39.73293938692693 42.53240983700787 39.92501921906084 42.2068127940224L36.370238528799874 42.51781580574109Q35.634766661849326 42.58216125644151 35.24678485185671 42.48376573710651Q34.85880304186409 42.38537021777151 34.80977793656854 41.8250107000949Q34.77377512486711 41.41349667930114 35.036884208870454 41.14344382903472Q35.2999932928738 40.873390978768306 35.82533034069562 40.82742994255372L41.31510249043363 40.347137114111305Q42.07684120977527 40.28049361160016 42.503510862228374 40.46814205385813Q42.93018051468148 40.6557904961161 42.980737654517526 41.2336612487201Q42.997590034462874 41.42628483292143 42.93679088314032 41.6389359987505Q42.875991731817756 41.85158716457957 42.79117019877073 41.991347616507696Q42.70634866572371 42.13110806843582 42.55646130522369 42.333908172039926Q42.40657394472368 42.53670827564403 42.18439717384746 42.82082528312175Z",
			"M51.52664100761214 42.00348485577237 47.577035929829535 47.280883653100524 52.26129127290742 46.87106441352047Q52.83040640804772 46.82127329095467 53.142705311092136 47.063041053679406Q53.45500421413655 47.30480881640414 53.491773043108225 47.7250784546616Q53.5270098375394 48.12783685799166 53.2646667708063 48.40664532572177Q53.0023237040732 48.685453793451885 52.4244529514692 48.73601093328793L45.94529602833343 49.30286371326782Q45.26235786616507 49.362613060346774 44.89922200662447 49.09441373148544Q44.53608614708387 48.8262144026241 44.49089112813953 48.30963297226598Q44.46408052368102 48.00318636103658 44.673288582107205 47.67167947477878Q44.8824966405334 47.34017258852097 45.55395248427455 46.44327746149909Q46.26535632898297 45.49877416080752 46.846846813675 44.733266876885196Q47.42833729836704 43.96775959296287 47.92593698102782 43.30222947374692Q48.42353666368859 42.63669935453097 48.7493599421901 42.17588438209473Q49.07518322069161 41.71506940965849 49.26726305282553 41.38947236667302L45.71248236256456 41.70047537839171Q44.97701049561401 41.76482082909213 44.58902868562139 41.66642530975713Q44.201046875628776 41.56802979042213 44.15202177033322 41.00767027274552Q44.11601895863179 40.59615625195176 44.37912804263514 40.326103401685344Q44.642237126638484 40.05605055141893 45.167574174460306 40.01008951520434L50.657346324198315 39.52979668676193Q51.41908504353995 39.46315318425078 51.84575469599306 39.65080162650875Q52.272424348446165 39.83845006876672 52.32298148828221 40.41632082137072Q52.33983386822756 40.60894440557205 52.279034716905 40.82159557140112Q52.21823556558244 41.03424673723019 52.13341403253541 41.17400718915832Q52.04859249948839 41.31376764108644 51.898705138988376 41.51656774469055Q51.748817778488366 41.71936784829465 51.52664100761214 42.00348485577237Z"
		];
		function BuzBuzzLogo({ size = 16 }) {
			return (0, react.createElement)("svg", {
				width: size,
				height: size,
				viewBox: "0 0 64 64",
				"aria-hidden": true
			}, (0, react.createElement)("rect", {
				width: 64,
				height: 64,
				rx: 16,
				fill: "#1865FF"
			}), ...DOTS.map(([cx, cy, r], i) => (0, react.createElement)("circle", {
				key: `d${i}`,
				cx,
				cy,
				r,
				fill: "#fff"
			})), (0, react.createElement)("g", {
				fill: "#fff",
				stroke: "#fff",
				strokeWidth: .8,
				strokeLinejoin: "round",
				paintOrder: "stroke fill"
			}, ...PATHS.map((d, i) => (0, react.createElement)("path", {
				key: `p${i}`,
				d
			}))));
		}
		//#endregion
		//#region src/shared/buzbuzz-protocol.ts
		/**
		* 设置页 ↔ 宿主的共享协议（纯类型 + 纯常量，零 node 依赖）
		*
		* 宿主（src/buzbuzz/routes.ts）与浏览器（src/client/）各自 import，
		* 客户端 tsdown 构建会把本文件内联进 bundle。
		*/
		const ROUTE_BASE = "/buzbuzz/im-buzbuzz";
		const STATE_PATH = `${ROUTE_BASE}/state`;
		const ACTION_PATH = `${ROUTE_BASE}/action`;
		const SETTINGS_PATH = `${ROUTE_BASE}/settings`;
		/** 设置页的只读信息：工作目录 */
		const INFO_PATH = `${ROUTE_BASE}/info`;
		/** 导入原来的聊天记录：POST 一批（设置页解析好、分好批），宿主转交 BuzBuzz */
		const IMPORT_PATH = `${ROUTE_BASE}/import`;
		/** 插件更新：GET 看有没有新版，POST 点「更新」 */
		const UPDATE_PATH = `${ROUTE_BASE}/update`;
		const DEFAULT_SETTINGS = {
			dmPersona: "",
			groupPersona: "",
			groupMode: "mention",
			streaming: true
		};
		const PERSONA_MAX = 4e3;
		//#endregion
		//#region src/shared/chat-import.ts
		const IMPORT_TEXT_MAX = 4e3;
		/**
		* 给用户复制、发给他自己电脑上的 DeepSeek Harness 的提示词（用户 2026-11-30）：让 DSH 运行 BuzBuzz 插件自带的导出脚本
		* （dsh-buzbuzz 包里的 tools/export-chat.mjs），把以前在别的聊天软件里和用户的私聊导出到桌面的 buzbuzz-chat.json；
		* 用户再在这里选这个文件导入。BuzBuzz 和插件本身不读用户电脑上的东西。不能提原来是哪个聊天软件。
		*/
		const EXPORT_FILE_NAME = "buzbuzz-chat.json";
		function importPrompt() {
			return `请帮我把以前和你的私聊记录导出成一个文件，我要导入到 BuzBuzz。

1. BuzBuzz 插件里带了一个导出脚本 export-chat.mjs，在 DeepSeek Harness 的数据目录（默认是我用户目录下的 .dsh）里，一般是 .dsh/profiles/<配置名>/node_modules/dsh-buzbuzz/tools/export-chat.mjs。找不到就告诉我，我先把 BuzBuzz 插件更新到最新版。
2. 用 Node 运行它：node "<脚本路径>"。命令行里没有 node 的话，用 DeepSeek Harness 安装目录里自带的 node（resources/runtime/primary-runtime/dependencies/node/bin 下）。这个脚本只读会话记录，只会在桌面写一个 ${EXPORT_FILE_NAME}，不会改动别的东西。
3. 把脚本打印的结果告诉我：导出了多少条、文件存在哪。
4. 如果它列出了旧私聊（「按主人算进去的」或「认不出是谁的」），把列表原样给我看。认不出是谁的那些，等我确认都是我自己的，再加 --include-unsure 重新跑一次，不要自己决定。`;
		}
		const LOCAL_RE = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?$/;
		/** 时间 → 毫秒；看不懂返回 null */
		function parseImportTime(v) {
			if (typeof v === "number" && Number.isFinite(v)) return v >= 0xe8d4a51000 ? Math.round(v) : Math.round(v * 1e3);
			if (typeof v !== "string") return null;
			const s = v.trim();
			const m = LOCAL_RE.exec(s);
			if (m) {
				const [y, mo, d, h, mi, se] = m.slice(1).map((x) => x === void 0 ? 0 : Number(x));
				if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || se > 59) return null;
				return Date.UTC(y, mo - 1, d, h - 8, mi, se);
			}
			if (/^\d{4}-\d{2}-\d{2}T.+([+-]\d{2}:?\d{2}|Z)$/.test(s)) {
				const t = Date.parse(s);
				return Number.isNaN(t) ? null : t;
			}
			return null;
		}
		/** AI 常把 JSON 包在 ```json … ``` 里，去掉 */
		function stripFence(text) {
			const t = text.trim().replace(/^﻿/, "");
			const m = /^```[a-zA-Z]*\s*\n([\s\S]*?)\n?```\s*$/.exec(t);
			return m ? m[1] : t;
		}
		/** 解析整理好的聊天记录文件；有问题的列前 5 条出来，整份不导（免得导一半） */
		function parseChatExport(text, now = Date.now()) {
			let data;
			try {
				data = JSON.parse(stripFence(text));
			} catch {
				return {
					ok: false,
					errors: ["文件不是规定的格式（不是 JSON）。请用上面的提示词让 AI 重新整理，只保存它输出的 JSON。"]
				};
			}
			const list = Array.isArray(data) ? data : data !== null && typeof data === "object" && Array.isArray(data.messages) ? data.messages : null;
			if (list === null) return {
				ok: false,
				errors: ["文件里没有 messages 聊天记录列表。请用上面的提示词让 AI 重新整理。"]
			};
			if (list.length === 0) return {
				ok: false,
				errors: ["文件里一条聊天记录都没有。"]
			};
			const errors = [];
			const messages = [];
			const floor = Date.UTC(2010, 0, 1);
			list.forEach((raw, i) => {
				const n = i + 1;
				const r = raw !== null && typeof raw === "object" ? raw : null;
				if (r === null) {
					errors.push(`第 ${n} 条：格式不对`);
					return;
				}
				const from = typeof r.from === "string" ? r.from.trim().toLowerCase() : "";
				if (from !== "me" && from !== "bot") {
					errors.push(`第 ${n} 条：from 只能是 me 或 bot`);
					return;
				}
				const content = typeof r.text === "string" ? r.text.trim() : "";
				if (content === "") {
					errors.push(`第 ${n} 条：没有消息内容（text）`);
					return;
				}
				if ([...content].length > 4e3) {
					errors.push(`第 ${n} 条：太长了，一条最多 ${IMPORT_TEXT_MAX} 字`);
					return;
				}
				if (r.time === void 0 || r.time === null || r.time === "") {
					errors.push(`第 ${n} 条：没有时间（time）`);
					return;
				}
				const t = parseImportTime(r.time);
				if (t === null) {
					errors.push(`第 ${n} 条：时间看不懂（${String(r.time).slice(0, 30)}），要写成 2025-03-09 21:14 这样`);
					return;
				}
				if (t < floor || t > now) {
					errors.push(`第 ${n} 条：时间不对（${String(r.time).slice(0, 30)}）`);
					return;
				}
				messages.push({
					from: from === "me" ? "user" : "bot",
					content,
					timestamp: t
				});
			});
			if (errors.length > 0) {
				const more = errors.length > 5 ? [`……一共 ${errors.length} 条有问题`] : [];
				return {
					ok: false,
					errors: [...errors.slice(0, 5), ...more]
				};
			}
			messages.sort((a, b) => a.timestamp - b.timestamp);
			for (let i = 1; i < messages.length; i++) if (messages[i].timestamp <= messages[i - 1].timestamp) messages[i].timestamp = messages[i - 1].timestamp + 1;
			return {
				ok: true,
				messages,
				mine: messages.filter((m) => m.from === "user").length,
				bot: messages.filter((m) => m.from === "bot").length,
				first: messages[0].timestamp,
				last: messages[messages.length - 1].timestamp
			};
		}
		/** 分批：每批最多 500 条、请求体不超过约 400KB（服务器限制请求大小） */
		function importBatches(messages, maxCount = 500, maxBytes = 409600) {
			const out = [];
			let cur = [];
			let bytes = 0;
			for (const m of messages) {
				const size = new TextEncoder().encode(m.content).length + 80;
				if (cur.length > 0 && (cur.length >= maxCount || bytes + size > maxBytes)) {
					out.push(cur);
					cur = [];
					bytes = 0;
				}
				cur.push(m);
				bytes += size;
			}
			if (cur.length > 0) out.push(cur);
			return out;
		}
		//#endregion
		//#region src/client/page.ts
		/**
		* BuzBuzz 插件页（设置页栏目、左边栏页面共用同一个组件）。
		* 照 BuzBuzz 仓库交接包《养鱼一期-界面设计稿》§11：未连接直接显示二维码；已连接只留「人设」和「在群聊里」。
		*/
		function usePluginState() {
			const [loaded, setLoaded] = (0, react.useState)({ kind: "loading" });
			const tickRef = (0, react.useRef)(0);
			const load = (0, react.useCallback)(async () => {
				const tick = ++tickRef.current;
				try {
					const res = await fetch(STATE_PATH, { cache: "no-store" });
					if (tick !== tickRef.current) return;
					if (!res.ok) {
						setLoaded({ kind: "gone" });
						return;
					}
					setLoaded({
						kind: "ok",
						state: await res.json()
					});
				} catch {
					if (tick === tickRef.current) setLoaded({ kind: "gone" });
				}
			}, []);
			(0, react.useEffect)(() => {
				load();
				const timer = setInterval(() => {
					load();
				}, 1500);
				return () => clearInterval(timer);
			}, [load]);
			return {
				loaded,
				refresh: () => {
					load();
				}
			};
		}
		async function postAction(action) {
			try {
				const res = await fetch(ACTION_PATH, {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify(action)
				});
				return await res.json().catch(() => null) ?? {
					ok: res.ok,
					error: res.ok ? void 0 : `请求失败（${res.status}）`
				};
			} catch (err) {
				return {
					ok: false,
					error: err instanceof Error ? err.message : String(err)
				};
			}
		}
		function BuzBuzzPanel() {
			const { loaded, refresh } = usePluginState();
			const [manual, setManual] = (0, react.useState)(false);
			const run = (0, react.useCallback)(async (action) => {
				const r = await postAction(action);
				refresh();
				return r;
			}, [refresh]);
			if (loaded.kind === "loading") return (0, react.createElement)("div", { className: "bbz-wrap" }, (0, react.createElement)("div", { className: "bbz-card bbz-center" }, (0, react.createElement)("div", { className: "bbz-spinner" })));
			if (loaded.kind === "gone") return (0, react.createElement)("div", { className: "bbz-wrap" }, (0, react.createElement)("div", { className: "bbz-card bbz-center" }, (0, react.createElement)("p", { className: "bbz-hint" }, "插件没有启用，或者正在重新加载，稍等一下。"), (0, react.createElement)("p", { className: "bbz-small" }, "一直这样的话，在「插件」里确认 BuzBuzz 插件已启用。")));
			const state = loaded.state;
			const showManual = manual && (state.phase === "binding" || state.phase === "stopped");
			return (0, react.createElement)("div", { className: "bbz-wrap" }, (0, react.createElement)(UpdateBanner), showManual ? (0, react.createElement)(ManualForm, {
				onDone: () => setManual(false),
				onQr: () => {
					setManual(false);
					if (state.phase === "stopped") run({ action: "change" });
				},
				run
			}) : (0, react.createElement)(StatusCard, {
				state,
				run,
				onManual: () => setManual(true),
				onRefresh: refresh
			}), (0, react.createElement)(SettingsCard), state.phase === "connected" ? (0, react.createElement)(ImportCard, { botName: state.bot?.name ?? "机器人" }) : null);
		}
		function UpdateBanner() {
			const [info, setInfo] = (0, react.useState)(null);
			(0, react.useEffect)(() => {
				let alive = true;
				const load = () => fetch(UPDATE_PATH, { cache: "no-store" }).then((r) => r.ok ? r.json() : null).then((v) => {
					if (alive && v) setInfo(v);
				}).catch(() => {});
				load();
				const t = setInterval(load, 6e5);
				return () => {
					alive = false;
					clearInterval(t);
				};
			}, []);
			if (!info || info.status === "idle" || !info.latest) return null;
			const update = async () => {
				setInfo({
					...info,
					status: "updating"
				});
				try {
					const r = await fetch(UPDATE_PATH, {
						method: "POST",
						headers: { "content-type": "application/json" },
						body: "{}"
					});
					setInfo(await r.json());
				} catch (err) {
					setInfo({
						...info,
						status: "error",
						error: err instanceof Error ? err.message : String(err)
					});
				}
			};
			return (0, react.createElement)("div", { className: "bbz-card bbz-update" }, info.status === "done" ? (0, react.createElement)("p", { className: "bbz-hint" }, `已更新到 ${info.latest}，重启 DeepSeek Harness 后生效。`) : (0, react.createElement)("div", { className: "bbz-row" }, (0, react.createElement)("span", {
				className: "bbz-hint",
				style: { flex: 1 }
			}, `BuzBuzz 插件有新版本 ${info.latest}（现在是 ${info.current}）`), (0, react.createElement)("button", {
				className: "bbz-btn bbz-primary",
				disabled: info.status === "updating",
				onClick: () => void update()
			}, info.status === "updating" ? "更新中…" : "更新")), info.status === "error" && info.error ? (0, react.createElement)("p", { className: "bbz-error" }, info.error) : null);
		}
		function fmtDay(ms) {
			const d = new Date(ms);
			return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
		}
		async function copyText(text) {
			try {
				await navigator.clipboard.writeText(text);
				return true;
			} catch {
				return false;
			}
		}
		function ImportCard({ botName }) {
			const fileRef = (0, react.useRef)(null);
			const [copied, setCopied] = (0, react.useState)(null);
			const [fileName, setFileName] = (0, react.useState)(null);
			const [parsed, setParsed] = (0, react.useState)(null);
			const [progress, setProgress] = (0, react.useState)(null);
			const [done, setDone] = (0, react.useState)(null);
			const [error, setError] = (0, react.useState)(null);
			const choose = async (f) => {
				if (!f) return;
				setDone(null);
				setError(null);
				setParsed(null);
				setFileName(f.name);
				if (f.size > 10485760) {
					setParsed({
						ok: false,
						errors: ["文件太大了（最多 10MB），请分成几份分别导入"]
					});
					return;
				}
				setParsed(parseChatExport(await f.text()));
			};
			const run = async () => {
				if (!parsed?.ok || progress) return;
				const batches = importBatches(parsed.messages);
				let imported = 0, skipped = 0;
				setError(null);
				try {
					for (let i = 0; i < batches.length; i++) {
						setProgress(batches.length > 1 ? `导入中 ${i + 1}/${batches.length}…` : "导入中…");
						const res = await fetch(IMPORT_PATH, {
							method: "POST",
							headers: { "content-type": "application/json" },
							body: JSON.stringify({ messages: batches[i] })
						});
						const r = await res.json().catch(() => null);
						if (!r || !r.ok) throw new Error(r?.error ?? `导入失败（${res.status}）`);
						imported += r.imported ?? 0;
						skipped += r.skipped ?? 0;
					}
					setDone({
						imported,
						skipped
					});
					setParsed(null);
					setFileName(null);
				} catch (err) {
					const msg = err instanceof Error ? err.message : String(err);
					setError(`${msg}${imported > 0 ? `（已经导入 ${imported} 条，再导一次不会重复）` : ""}`);
				} finally {
					setProgress(null);
				}
			};
			return (0, react.createElement)("div", { className: "bbz-card" }, (0, react.createElement)("p", { className: "bbz-section-title" }, "导入原来的聊天记录"), (0, react.createElement)("p", { className: "bbz-hint" }, `把你以前和「${botName}」的私聊记录搬过来：聊天记录会出现在 BuzBuzz 的私聊里，机器人也会记得这些对话。`), (0, react.createElement)("div", { className: "bbz-field" }, (0, react.createElement)("span", { className: "bbz-label" }, "1. 复制提示词，在你电脑上的 DeepSeek Harness 里新建一个对话发给它，它会用 BuzBuzz 插件自带的脚本，把你们以前的私聊导出到桌面的 buzbuzz-chat.json"), (0, react.createElement)("textarea", {
				className: "bbz-textarea bbz-textarea-sm",
				readOnly: true,
				value: importPrompt()
			}), (0, react.createElement)("div", {
				className: "bbz-row",
				style: { justifyContent: "flex-start" }
			}, (0, react.createElement)("button", {
				className: "bbz-btn",
				onClick: () => void copyText(importPrompt()).then((ok) => setCopied(ok ? "已复制" : "复制失败，请手动选中复制"))
			}, "复制提示词"), copied ? (0, react.createElement)("span", { className: "bbz-small" }, copied) : null)), (0, react.createElement)("div", { className: "bbz-field" }, (0, react.createElement)("span", { className: "bbz-label" }, "2. 选中桌面上的 buzbuzz-chat.json（里面是你们完整的私聊，导入前可以先打开看看）"), (0, react.createElement)("div", {
				className: "bbz-row",
				style: { justifyContent: "flex-start" }
			}, (0, react.createElement)("button", {
				className: "bbz-btn",
				disabled: !!progress,
				onClick: () => fileRef.current?.click()
			}, fileName ? "重新选择" : "选择文件"), fileName ? (0, react.createElement)("span", { className: "bbz-small" }, fileName) : null), (0, react.createElement)("input", {
				ref: fileRef,
				type: "file",
				accept: ".json,.txt,application/json,text/plain",
				hidden: true,
				onChange: (e) => {
					choose(e.target.files?.[0]);
					e.target.value = "";
				}
			})), parsed && !parsed.ok ? (0, react.createElement)("div", { className: "bbz-error" }, (0, react.createElement)("div", null, "这份文件导不了："), ...parsed.errors.map((x, i) => (0, react.createElement)("div", { key: i }, `· ${x}`))) : null, parsed?.ok ? (0, react.createElement)("p", { className: "bbz-hint" }, `共 ${parsed.messages.length} 条：你说的 ${parsed.mine} 条，机器人说的 ${parsed.bot} 条；` + (fmtDay(parsed.first) === fmtDay(parsed.last) ? fmtDay(parsed.first) : `${fmtDay(parsed.first)} 到 ${fmtDay(parsed.last)}`)) : null, error ? (0, react.createElement)("p", { className: "bbz-error" }, error) : null, done && done.imported === 0 ? (0, react.createElement)("p", { className: "bbz-hint" }, "这些记录都已经导入过了（或没通过审核），没有新导入的。") : done ? (0, react.createElement)("p", { className: "bbz-hint" }, `导入好了：${done.imported} 条${done.skipped > 0 ? `，跳过 ${done.skipped} 条（已经导入过的，或没通过审核的）` : ""}。去 BuzBuzz 和「${botName}」的私聊里就能看到，机器人也会记得这些对话（会先整理成要点）。`) : null, (0, react.createElement)("div", { className: "bbz-actions" }, (0, react.createElement)("span", {
				className: "bbz-small",
				style: { flex: 1 }
			}, "只导你和这个机器人的私聊。同一份记录导两次不会重复。"), (0, react.createElement)("button", {
				className: "bbz-btn bbz-primary",
				disabled: !parsed?.ok || !!progress,
				onClick: () => void run()
			}, progress ?? "导入")));
		}
		function StatusCard({ state, run, onManual, onRefresh }) {
			switch (state.phase) {
				case "binding": return (0, react.createElement)(BindingCard, {
					state,
					run,
					onManual
				});
				case "connecting": return (0, react.createElement)(ConnectingCard, {
					state,
					run
				});
				case "connected": return (0, react.createElement)(ConnectedCard, {
					bot: state.bot,
					appId: state.appId,
					issue: state.replyIssue ?? null,
					run,
					onRefresh
				});
				case "stopped": return (0, react.createElement)("div", { className: "bbz-card" }, (0, react.createElement)(BotHeader, {
					bot: state.bot,
					appId: state.appId,
					online: false
				}), (0, react.createElement)("p", {
					className: "bbz-error",
					style: { marginTop: 12 }
				}, state.message), (0, react.createElement)("div", {
					className: "bbz-row",
					style: {
						justifyContent: "flex-start",
						marginTop: 12
					}
				}, state.reason === "failed" ? (0, react.createElement)("button", {
					className: "bbz-btn bbz-primary",
					onClick: () => void run({ action: "retry" })
				}, "重试") : null, (0, react.createElement)("button", {
					className: `bbz-btn${state.reason === "failed" ? "" : " bbz-primary"}`,
					onClick: () => void run({ action: "change" })
				}, "重新扫码绑定"), (0, react.createElement)("button", {
					className: "bbz-btn",
					onClick: onManual
				}, "手动填写")));
			}
		}
		function BindingCard({ state, run, onManual }) {
			const qr = state.qr;
			return (0, react.createElement)("div", { className: "bbz-card bbz-center" }, qr?.svg ? (0, react.createElement)("img", {
				className: "bbz-qr",
				src: qr.svg,
				alt: "连接 BuzBuzz 的二维码",
				width: 180,
				height: 180
			}) : (0, react.createElement)("div", { className: "bbz-qr-empty" }, qr ? "二维码暂时显示不了" : (0, react.createElement)("div", { className: "bbz-spinner" })), (0, react.createElement)("p", { className: "bbz-title" }, "扫码绑定 BuzBuzz 机器人"), (0, react.createElement)("p", { className: "bbz-hint" }, "使用手机扫描二维码（已登录 BuzBuzz），选好或新建一个机器人完成绑定"), qr ? (0, react.createElement)("a", {
				className: "bbz-link",
				href: qr.url,
				target: "_blank",
				rel: "noreferrer"
			}, "二维码显示异常？在浏览器中打开") : null, state.error ? (0, react.createElement)("p", { className: "bbz-error" }, `${state.error}，正在重试…`) : null, (0, react.createElement)("div", {
				className: "bbz-row",
				style: { marginTop: 8 }
			}, (0, react.createElement)("button", {
				className: "bbz-btn",
				onClick: () => void run({ action: "refresh" })
			}, "刷新二维码"), (0, react.createElement)("button", {
				className: "bbz-btn",
				onClick: onManual
			}, "手动填写")), (0, react.createElement)("p", { className: "bbz-small" }, "二维码过期会自动换新"));
		}
		function ConnectingCard({ state, run }) {
			const [now, setNow] = (0, react.useState)(Date.now());
			(0, react.useEffect)(() => {
				const t = setInterval(() => setNow(Date.now()), 1e3);
				return () => clearInterval(t);
			}, []);
			const slow = now - state.since > 3e4;
			return (0, react.createElement)("div", { className: "bbz-card" }, state.bot ? (0, react.createElement)(BotHeader, {
				bot: state.bot,
				appId: state.appId,
				online: false
			}) : null, (0, react.createElement)("div", {
				className: "bbz-center",
				style: { marginTop: state.bot ? 16 : 0 }
			}, (0, react.createElement)("div", { className: "bbz-spinner" }), (0, react.createElement)("p", { className: "bbz-hint" }, state.reconnecting ? "连接断开了，正在重连…" : "已确认 · 正在连接机器人，稍候…"), slow ? (0, react.createElement)("p", { className: "bbz-small" }, "一直没好？检查一下网络，或者点「重试」。") : null, slow ? (0, react.createElement)("button", {
				className: "bbz-btn",
				onClick: () => void run({ action: "retry" })
			}, "重试") : null));
		}
		function ConnectedCard({ bot, appId, issue, run, onRefresh }) {
			const [confirm, setConfirm] = (0, react.useState)(null);
			const name = bot?.name ?? "机器人";
			return (0, react.createElement)("div", { className: "bbz-card" }, (0, react.createElement)(BotHeader, {
				bot,
				appId,
				online: true
			}), issue ? (0, react.createElement)("p", {
				className: "bbz-error",
				style: { marginTop: 12 }
			}, issue.text) : null, (0, react.createElement)("p", {
				className: "bbz-small",
				style: { marginTop: 12 }
			}, `去 BuzBuzz 的私聊里和「${name}」说话。`), (0, react.createElement)("div", {
				className: "bbz-row",
				style: {
					justifyContent: "flex-start",
					marginTop: 12
				}
			}, (0, react.createElement)("button", {
				className: "bbz-btn",
				onClick: onRefresh
			}, "刷新状态"), (0, react.createElement)("button", {
				className: "bbz-btn",
				onClick: () => setConfirm("change")
			}, "更换机器人"), (0, react.createElement)("button", {
				className: "bbz-btn bbz-danger",
				onClick: () => setConfirm("disconnect")
			}, "解绑")), confirm === null ? null : (0, react.createElement)("div", { className: "bbz-confirm" }, (0, react.createElement)("p", { className: "bbz-hint" }, confirm === "change" ? `换成另一个机器人？「${name}」会在 BuzBuzz 上显示离线，之后还可以再连回来。` : `确定解绑吗？解绑后「${name}」立即下线，插件回到扫码绑定。它还在 BuzBuzz 上，发给它的消息先暂存（最多 24 小时），之后可以再绑回来。`), (0, react.createElement)("div", { className: "bbz-actions" }, (0, react.createElement)("button", {
				className: "bbz-btn",
				onClick: () => setConfirm(null)
			}, "取消"), (0, react.createElement)("button", {
				className: `bbz-btn ${confirm === "disconnect" ? "bbz-danger" : "bbz-primary"}`,
				onClick: () => {
					setConfirm(null);
					run({ action: confirm });
				}
			}, confirm === "change" ? "更换" : "解绑"))));
		}
		function BotHeader({ bot, appId, online }) {
			const name = bot?.name ?? `机器人 ${appId}`;
			return (0, react.createElement)("div", { className: "bbz-bot" }, bot?.avatarUrl ? (0, react.createElement)("img", {
				className: "bbz-avatar",
				src: bot.avatarUrl,
				alt: ""
			}) : (0, react.createElement)("div", {
				className: "bbz-avatar",
				"aria-hidden": true
			}, name.slice(0, 1)), (0, react.createElement)("div", { className: "bbz-bot-main" }, (0, react.createElement)("div", { className: "bbz-bot-name" }, (0, react.createElement)("span", null, name), (0, react.createElement)("span", { className: `bbz-badge${online ? " bbz-badge-on" : ""}` }, online ? "在线" : "离线")), (0, react.createElement)("p", {
				className: "bbz-small",
				style: { marginTop: 2 }
			}, [
				online ? "已连接到 BuzBuzz" : "BuzBuzz 机器人",
				`编号 ${appId}`,
				bot?.ownerName ? `创建者：${bot.ownerName}` : null
			].filter(Boolean).join(" · "))));
		}
		function ManualForm({ onDone, onQr, run }) {
			const [appId, setAppId] = (0, react.useState)("");
			const [secret, setSecret] = (0, react.useState)("");
			const [busy, setBusy] = (0, react.useState)(false);
			const [error, setError] = (0, react.useState)(null);
			const submit = async () => {
				setBusy(true);
				setError(null);
				const r = await run({
					action: "manual",
					appId,
					appSecret: secret
				});
				setBusy(false);
				if (r.ok) {
					setSecret("");
					onDone();
				} else setError(r.error ?? "保存失败");
			};
			return (0, react.createElement)("div", { className: "bbz-card" }, (0, react.createElement)("p", { className: "bbz-section-title" }, "手动填写"), (0, react.createElement)("p", {
				className: "bbz-small",
				style: { marginBottom: 12 }
			}, "编号和密钥在 BuzBuzz：机器人资料卡 →「机器人管理」→「连接信息」。"), (0, react.createElement)("label", { className: "bbz-field" }, (0, react.createElement)("span", { className: "bbz-label" }, "编号（AppID）"), (0, react.createElement)("input", {
				className: "bbz-input",
				value: appId,
				inputMode: "numeric",
				autoComplete: "off",
				onChange: (e) => setAppId(e.target.value)
			})), (0, react.createElement)("label", { className: "bbz-field" }, (0, react.createElement)("span", { className: "bbz-label" }, "密钥（AppSecret）"), (0, react.createElement)("input", {
				className: "bbz-input",
				type: "password",
				value: secret,
				autoComplete: "off",
				onChange: (e) => setSecret(e.target.value)
			})), error ? (0, react.createElement)("p", { className: "bbz-error" }, error) : null, (0, react.createElement)("div", {
				className: "bbz-actions",
				style: { marginTop: 8 }
			}, (0, react.createElement)("button", {
				className: "bbz-link",
				onClick: onQr
			}, "改用扫码绑定"), (0, react.createElement)("button", {
				className: "bbz-btn bbz-primary",
				disabled: busy || appId.trim() === "" || secret.trim() === "",
				onClick: () => void submit()
			}, busy ? "正在验证…" : "保存")));
		}
		function SettingsCard() {
			const [settings, setSettings] = (0, react.useState)(null);
			const [saved, setSaved] = (0, react.useState)(null);
			const [status, setStatus] = (0, react.useState)({ kind: "idle" });
			const dirtyRef = (0, react.useRef)(false);
			const [info, setInfo] = (0, react.useState)(null);
			(0, react.useEffect)(() => {
				fetch(INFO_PATH, { cache: "no-store" }).then((r) => r.json()).then((b) => setInfo(b)).catch(() => setInfo(null));
			}, []);
			(0, react.useEffect)(() => {
				let alive = true;
				const load = async (first) => {
					if (!first && dirtyRef.current) return;
					try {
						const s = (await (await fetch(SETTINGS_PATH, { cache: "no-store" })).json()).settings ?? DEFAULT_SETTINGS;
						if (alive && (first || !dirtyRef.current)) {
							setSettings(s);
							setSaved(s);
						}
					} catch {
						if (alive && first) {
							setSettings(DEFAULT_SETTINGS);
							setSaved(DEFAULT_SETTINGS);
						}
					}
				};
				load(true);
				const timer = setInterval(() => {
					load(false);
				}, 5e3);
				const onFocus = () => {
					load(false);
				};
				window.addEventListener("focus", onFocus);
				return () => {
					alive = false;
					clearInterval(timer);
					window.removeEventListener("focus", onFocus);
				};
			}, []);
			if (settings === null) return null;
			const dirty = JSON.stringify(settings) !== JSON.stringify(saved);
			dirtyRef.current = dirty;
			const patch = (p) => {
				setSettings({
					...settings,
					...p
				});
				setStatus({ kind: "idle" });
			};
			const save = async () => {
				setStatus({ kind: "saving" });
				try {
					const res = await fetch(SETTINGS_PATH, {
						method: "POST",
						headers: { "content-type": "application/json" },
						body: JSON.stringify(settings)
					});
					const body = await res.json();
					if (!res.ok || !body.ok || !body.settings) {
						setStatus({
							kind: "error",
							text: body.error ?? "保存失败"
						});
						return;
					}
					setSettings(body.settings);
					setSaved(body.settings);
					const reconnect = saved !== null && saved.streaming !== body.settings.streaming;
					setStatus({
						kind: "saved",
						warn: body.personaError ? `已保存在这台电脑上，但没同步到 BuzBuzz：${body.personaError}。下次连上会自动同步` : void 0,
						reconnect
					});
				} catch (err) {
					setStatus({
						kind: "error",
						text: err instanceof Error ? err.message : String(err)
					});
				}
			};
			return (0, react.createElement)("div", { className: "bbz-card" }, (0, react.createElement)("p", { className: "bbz-section-title" }, "人设"), (0, react.createElement)("div", { className: "bbz-field" }, null, (0, react.createElement)("textarea", {
				className: "bbz-textarea",
				value: settings.dmPersona,
				maxLength: PERSONA_MAX,
				placeholder: "它是谁、怎么跟你说话……",
				onChange: (e) => patch({ dmPersona: e.target.value })
			}), (0, react.createElement)("span", { className: "bbz-count" }, `${settings.dmPersona.length} / ${PERSONA_MAX}`), (0, react.createElement)("span", { className: "bbz-small" }, "跟 BuzBuzz 网页「机器人管理 → 人设」同步，在哪边改都行")), null, null, null, null, (0, react.createElement)("p", {
				className: "bbz-section-title",
				style: { marginTop: 8 }
			}, "基础设置"), (0, react.createElement)("div", null, (0, react.createElement)(SwitchRow, {
				title: "流式输出",
				note: "边写边发，回复一段一段出现",
				on: settings.streaming,
				onChange: (v) => patch({ streaming: v })
			})), info?.workdir ? (0, react.createElement)("p", {
				className: "bbz-section-title",
				style: { marginTop: 12 }
			}, "工作目录") : null, info?.workdir ? (0, react.createElement)("div", { className: "bbz-field" }, (0, react.createElement)("span", { className: "bbz-mono" }, info.workdir), (0, react.createElement)("span", { className: "bbz-small" }, "它读写文件、导出聊天记录都在这个文件夹里（只读）")) : null, (0, react.createElement)("div", {
				className: "bbz-actions",
				style: { marginTop: 12 }
			}, status.kind === "saved" && !dirty ? (0, react.createElement)("span", { className: status.warn ? "bbz-error" : "bbz-small" }, status.warn ?? (status.reconnect ? "已保存，正在重新连接一下，几秒后生效" : "已保存，下一条消息就生效")) : null, status.kind === "error" ? (0, react.createElement)("span", { className: "bbz-error" }, status.text) : null, (0, react.createElement)("button", {
				className: "bbz-btn bbz-primary",
				disabled: !dirty || status.kind === "saving",
				onClick: () => void save()
			}, status.kind === "saving" ? "正在保存…" : "保存")));
		}
		function SwitchRow({ title, note, on, onChange }) {
			return (0, react.createElement)("div", { className: "bbz-setrow" }, (0, react.createElement)("div", { className: "bbz-setrow-main" }, (0, react.createElement)("span", null, title), (0, react.createElement)("span", { className: "bbz-small" }, note)), (0, react.createElement)("button", {
				type: "button",
				className: `bbz-switch${on ? " on" : ""}`,
				role: "switch",
				"aria-checked": on,
				"aria-label": title,
				onClick: () => onChange(!on)
			}));
		}
		//#endregion
		//#region src/client/styles.ts
		/**
		* 设置页样式。只用 DSH 宿主的 CSS 变量（--dsw-*），带兜底色，宿主换主题时跟着变。
		* 类名统一 bbz- 前缀，避免和别的插件撞。
		*/
		const STYLE_ID = "im-buzbuzz-panel-styles";
		const CSS = `
.bbz-page { padding: 24px 32px 48px; overflow-y: auto; height: 100%; box-sizing: border-box; }
.bbz-wrap { max-width: 560px; margin: 0 auto; display: flex; flex-direction: column; gap: 16px;
  color: var(--dsw-alias-label-primary, #1a1a1a); font-size: 14px; line-height: 20px; }
.bbz-card { background: var(--dsw-alias-bg-layer-1, #fff); border: 1px solid var(--dsw-alias-border-l2, #e5e5e5);
  border-radius: var(--dsw-radius-md, 12px); padding: 20px; }
.bbz-center { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 8px; }
.bbz-qr { width: 180px; height: 180px; border-radius: 8px; background: #fff; }
.bbz-qr-empty { width: 180px; height: 180px; border-radius: 8px; display: flex; align-items: center; justify-content: center;
  background: var(--dsw-alias-bg-layer-3, #f5f5f5); color: var(--dsw-alias-label-tertiary, #999); font-size: 13px; }
.bbz-title { font-size: 15px; font-weight: 600; margin: 4px 0 0; }
.bbz-hint { color: var(--dsw-alias-label-secondary, #666); font-size: 13px; margin: 0; }
.bbz-small { color: var(--dsw-alias-label-tertiary, #999); font-size: 12px; margin: 0; }
.bbz-error { color: var(--dsw-alias-danger, #e5484d); font-size: 13px; margin: 0; }
.bbz-link { color: var(--dsw-alias-brand, #1865ff); background: none; border: none; padding: 0; cursor: pointer; font-size: 13px; }
.bbz-link:hover { text-decoration: underline; }
.bbz-row { display: flex; gap: 8px; justify-content: center; flex-wrap: wrap; }
.bbz-btn { height: 32px; padding: 0 14px; border-radius: var(--dsw-radius-sm, 8px); cursor: pointer; font-size: 13px;
  border: 1px solid var(--dsw-alias-border-l3, #d9d9d9); background: var(--dsw-alias-bg-layer-1, #fff);
  color: var(--dsw-alias-label-primary, #1a1a1a); }
.bbz-btn:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(0,0,0,.04)); }
.bbz-btn:disabled { opacity: .5; cursor: default; }
.bbz-btn:focus-visible, .bbz-input:focus-visible, .bbz-textarea:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, #1865ff); outline-offset: 1px; }
.bbz-primary { background: var(--dsw-alias-brand, #1865ff); border-color: var(--dsw-alias-brand, #1865ff);
  color: var(--dsw-alias-label-primary-foreground, #fff); }
.bbz-primary:hover { background: var(--dsw-alias-brand-strong, #1453d6); }
.bbz-danger { color: var(--dsw-alias-danger, #e5484d); }
.bbz-bot { display: flex; align-items: center; gap: 12px; }
.bbz-avatar { width: 48px; height: 48px; border-radius: 50%; object-fit: cover; flex: none;
  background: var(--dsw-alias-bg-layer-3, #f0f0f0); display: flex; align-items: center; justify-content: center;
  font-size: 18px; color: var(--dsw-alias-label-secondary, #666); }
.bbz-bot-main { flex: 1; min-width: 0; }
.bbz-bot-name { font-size: 15px; font-weight: 600; display: flex; align-items: center; gap: 8px; }
.bbz-badge { font-size: 12px; font-weight: 400; padding: 0 6px; border-radius: 4px; line-height: 18px;
  border: 1px solid var(--dsw-alias-border-l3, #d9d9d9); color: var(--dsw-alias-label-secondary, #666); }
.bbz-badge-on { color: var(--dsw-alias-state-business-primary, #1a9e55); border-color: currentColor; }
.bbz-section-title { font-size: 14px; font-weight: 600; margin: 0 0 8px; }
.bbz-field { display: flex; flex-direction: column; gap: 6px; margin-bottom: 12px; }
.bbz-label { font-size: 13px; color: var(--dsw-alias-label-secondary, #666); }
.bbz-input, .bbz-textarea { width: 100%; box-sizing: border-box; border-radius: var(--dsw-radius-sm, 8px); font: inherit;
  border: 1px solid var(--dsw-alias-border-l3, #d9d9d9); background: var(--dsw-alias-bg-input, #fff);
  color: var(--dsw-alias-label-primary, #1a1a1a); padding: 8px 10px; }
.bbz-input { height: 36px; }
.bbz-textarea { min-height: 140px; resize: vertical; }
.bbz-textarea-sm { min-height: 80px; }
.bbz-count { align-self: flex-end; font-size: 12px; color: var(--dsw-alias-label-tertiary, #999); }
.bbz-choice { display: flex; align-items: flex-start; gap: 8px; padding: 6px 0; cursor: pointer; }
.bbz-choice input { margin-top: 3px; }
.bbz-actions { display: flex; align-items: center; gap: 12px; justify-content: flex-end; }
.bbz-confirm { margin-top: 12px; padding: 12px; border-radius: var(--dsw-radius-sm, 8px);
  background: var(--dsw-alias-bg-layer-3, #f5f5f5); display: flex; flex-direction: column; gap: 8px; }
.bbz-spinner { width: 28px; height: 28px; border-radius: 50%; border: 3px solid var(--dsw-alias-border-l2, #e5e5e5);
  border-top-color: var(--dsw-alias-brand, #1865ff); animation: bbz-spin 0.9s linear infinite; }
@keyframes bbz-spin { to { transform: rotate(360deg); } }
.bbz-setrow { display: flex; align-items: center; gap: 12px; padding: 10px 0;
  border-top: 1px solid var(--dsw-alias-border-l2, #eee); }
.bbz-setrow:first-of-type { border-top: none; }
.bbz-setrow-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.bbz-switch { position: relative; width: 36px; height: 20px; flex: none; border-radius: 10px; border: none; cursor: pointer; padding: 0;
  background: var(--dsw-alias-border-l3, #d0d0d0); transition: background .15s; }
.bbz-switch::after { content: ''; position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%;
  background: #fff; box-shadow: 0 1px 2px rgba(0,0,0,.2); transition: left .15s; }
.bbz-switch.on { background: var(--dsw-alias-brand, #1865ff); }
.bbz-switch.on::after { left: 18px; }
.bbz-select { height: 32px; min-width: 200px; max-width: 280px; border-radius: var(--dsw-radius-sm, 8px); font: inherit; font-size: 13px;
  border: 1px solid var(--dsw-alias-border-l3, #d9d9d9); background: var(--dsw-alias-bg-input, #fff);
  color: var(--dsw-alias-label-primary, #1a1a1a); padding: 0 8px; }
.bbz-mono { font-family: var(--dsw-font-mono, ui-monospace, Menlo, Consolas, monospace); font-size: 12px; word-break: break-all;
  color: var(--dsw-alias-label-secondary, #666); }
.bbz-plugin-open { height: 28px; padding: 0 12px; border-radius: var(--dsw-radius-sm, 8px); cursor: pointer;
  border: 1px solid var(--dsw-alias-border-l3, #d9d9d9); background: transparent; color: inherit; }
`;
		function installStyles() {
			if (typeof document === "undefined" || document.getElementById(STYLE_ID)) return;
			const el = document.createElement("style");
			el.id = STYLE_ID;
			el.textContent = CSS;
			document.head.appendChild(el);
		}
		//#endregion
		//#region src/client/index.ts
		const name = "im-buzbuzz-client";
		const inject = ["slots"];
		/** 本插件包名（插件详情页按它匹配，只在自己的详情页显示按钮） */
		const PACKAGE_NAME = "dsh-buzbuzz";
		/** 主面板 id（左边栏入口和 main 席位共用） */
		const MAIN_PANEL_ID = "im-buzbuzz";
		function SettingsSection() {
			return (0, react.createElement)(BuzBuzzPanel);
		}
		function MainPage() {
			return (0, react.createElement)("div", { className: "bbz-page" }, (0, react.createElement)(BuzBuzzPanel));
		}
		function OpenAction({ subject, packageName, onOpen }) {
			if (subject?.kind !== "bundle" && subject?.kind !== "row") return null;
			if (subject.pkg?.name !== packageName) return null;
			if (subject.kind === "row" && subject.row?.moduleName !== packageName) return null;
			return (0, react.createElement)("button", {
				type: "button",
				className: "bbz-plugin-open",
				onClick: onOpen
			}, "设置");
		}
		function apply(ctx) {
			installStyles();
			const slots = ctx.slots;
			const disposers = [];
			if (slots !== void 0) disposers.push(slots.inject("settings.section", () => slots.register({
				name: "settings.section",
				id: "buzbuzz",
				order: 7,
				label: "BuzBuzz"
			}, SettingsSection)));
			const ctxInject = ctx.inject;
			if (typeof ctxInject === "function") ctxInject.call(ctx, ["layout"], (pageCtx) => {
				const pageSlots = pageCtx.slots;
				const layout = pageCtx.layout;
				if (pageSlots === void 0 || layout === void 0) return void 0;
				const stopMain = pageSlots.inject("main", () => pageSlots.register({
					name: "main",
					key: MAIN_PANEL_ID
				}, MainPage));
				const stopActions = pageSlots.inject("plugins.detail.actions", () => pageSlots.register({
					name: "plugins.detail.actions",
					id: "im-buzbuzz-open",
					order: 20,
					inject: () => ({
						packageName: PACKAGE_NAME,
						onOpen: () => layout.selectPanel(MAIN_PANEL_ID)
					})
				}, OpenAction));
				const stopSidebar = pageSlots.inject("sidebar.panellist", () => pageSlots.register({
					name: "sidebar.panellist",
					id: MAIN_PANEL_ID,
					order: 10,
					label: "BuzBuzz"
				}, BuzBuzzLogo));
				return () => {
					stopActions();
					stopSidebar();
					stopMain();
				};
			});
			ctx.effect(() => () => {
				for (const dispose of disposers.reverse()) dispose();
			}, "im-buzbuzz-client.slots");
		}
		//#endregion
		exports.apply = apply;
		exports.inject = inject;
		exports.name = name;
		return module.exports;
	}
});

//# sourceMappingURL=client.js.map