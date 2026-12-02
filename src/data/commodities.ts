export interface MineralCommodityConfig {
  id: string; // TradingView ticker ID (e.g. OANDA:XAUUSD, TVC:SILVER, COMEX:ALI1!)
  symbol: string; // Clean display symbol (e.g. XAUUSD, XAGUSD, XPTUSD)
  yahooSym: string; // Real Yahoo Finance Futures/Spot ticker for 11-TF charts & live quotes
  nameThai: string;
  exchange: string;
  logoid: string;
  sector: string;
  newsQuery: string;
  popularityRank: number;
  aboutThai: string;
  productsThai: string;
  strengthsThai: string[];
  strategyThai: string;
}

export const MINERAL_COMMODITIES: MineralCommodityConfig[] = [
  {
    id: 'OANDA:XAUUSD',
    symbol: 'XAUUSD',
    yahooSym: 'GC=F',
    nameThai: 'ทองคำโลก 99.99% (Gold Spot)',
    exchange: 'GOLD SPOT',
    logoid: 'metal/gold',
    sector: 'Precious Metals',
    newsQuery: 'ราคาทองคำ ทองโลก XAUUSD Gold',
    popularityRank: 999_999_999_999,
    aboutThai:
      'ทองคำแท่งบริสุทธิ์ 99.99% (Gold Spot XAU/USD) เป็นสินทรัพย์ปลอดภัย (Safe Haven) ที่ซื้อขายตลอด 24 ชม. ทั่วโลก ใช้ป้องกันความเสี่ยงจากเงินเฟ้อ ค่าเงินดอลลาร์อ่อนค่า และความตึงเครียดภูมิรัฐศาสตร์',
    productsThai:
      'ปัจจัยขับเคลื่อนหลัก: ทิศทางดอกเบี้ยแท้จริงสหรัฐฯ (Real Yield), การเข้าซื้อทองคำสำรองของธนาคารกลางทั่วโลก และดัชนีดอลลาร์ (DXY)',
    strengthsThai: [
      'สภาพคล่องระดับโลกสูงสุดในกลุ่มโลหะมีค่า',
      'เป็นสินทรัพย์หลบภัยหลักเมื่อตลาดหุ้นผันผวนแรง',
      'ธนาคารกลางทั่วโลกถือครองเป็นทุนสำรองระยะยาว',
    ],
    strategyThai: 'เหมาะสำหรับทยอยสะสมเมื่อย่อลงใกล้แนวรับหลักหรือเมื่อดอลลาร์แข็งค่าระยะสั้น',
  },
  {
    id: 'TVC:SILVER',
    symbol: 'XAGUSD',
    yahooSym: 'SI=F',
    nameThai: 'แร่เงินโลก (Silver Spot)',
    exchange: 'SILVER SPOT',
    logoid: 'metal/silver',
    sector: 'Precious Metals',
    newsQuery: 'Silver price XAGUSD แร่เงินโลก',
    popularityRank: 980_000_000_000,
    aboutThai:
      'แร่เงิน (Silver Spot XAG/USD) มีสถานะทั้งเป็นโลหะมีค่าคู่กับทองคำและเป็นแร่ยุทธศาสตร์ในอุตสาหกรรมพลังงานสะอาด (แผงโซลาร์เซลล์, รถยนต์ไฟฟ้า EV และเซมิคอนดักเตอร์)',
    productsThai:
      'ปัจจัยขับเคลื่อนหลัก: ความต้องการใช้ผลิตแผงโซลาร์เซลล์ทั่วโลก, ทิศทางราคาทองคำ (Gold/Silver Ratio) และดอกเบี้ย Fed',
    strengthsThai: [
      'ได้แรงหนุน 2 ทางทั้งจากฐานะโลหะมีค่าและอุตสาหกรรมพลังงานสะอาด',
      'มักแกว่งแรงกว่าทองคำ (High Beta) สร้างโอกาสทำรอบได้สูง',
      'อุปทานเหมืองเงินทั่วโลกตึงตัวต่อเนื่อง',
    ],
    strategyThai: 'ความผันผวนสูงกว่าทองคำ ควรใช้ขนาดไม้เล็กลงและทยอยเข้าเมื่อย่อทดสอบแนวรับ EMA20/50',
  },
  {
    id: 'TVC:PLATINUM',
    symbol: 'XPTUSD',
    yahooSym: 'PL=F',
    nameThai: 'แพลทินัม / ทองคำขาว (Platinum)',
    exchange: 'PLATINUM SPOT',
    logoid: 'metal/platinum',
    sector: 'Precious Metals',
    newsQuery: 'Platinum price XPTUSD แพลทินัม',
    popularityRank: 960_000_000_000,
    aboutThai:
      'แพลทินัม (Platinum) เป็นโลหะมีค่าหายากกว่าทองคำ ใช้ในอุตสาหกรรมเครื่องประดับระดับสูง ตัวเร่งปฏิกิริยาไอเสียรถยนต์ และเทคโนโลยีเซลล์เชื้อเพลิงไฮโดรเจน (Hydrogen Fuel Cell)',
    productsThai:
      'ปัจจัยขับเคลื่อนหลัก: กำลังการผลิตเหมืองแอฟริกาใต้, ยอดผลิตรถยนต์โลก และการเติบโตของพลังงานไฮโดรเจนสีเขียว',
    strengthsThai: [
      'เป็นโลหะหายากที่มีอุปทานจำกัดมากในโลก',
      'มีบทบาทสำคัญในเศรษฐกิจพลังงานไฮโดรเจนระยะยาว',
      'มูลค่าเปรียบเทียบกับทองคำอยู่ในระดับต่ำกว่าค่าเฉลี่ยประวัติศาสตร์',
    ],
    strategyThai: 'เน้นเล่นตามกรอบแนวรับ-แนวต้านระยะกลาง และติดตามข่าวกำลังการผลิตจากแอฟริกาใต้',
  },
  {
    id: 'TVC:PALLADIUM',
    symbol: 'XPDUSD',
    yahooSym: 'PA=F',
    nameThai: 'แพลเลเดียม (Palladium)',
    exchange: 'PALLADIUM SPOT',
    logoid: 'metal/palladium',
    sector: 'Precious Metals',
    newsQuery: 'Palladium price XPDUSD แพลเลเดียม',
    popularityRank: 940_000_000_000,
    aboutThai:
      'แพลเลเดียม (Palladium) เป็นโลหะกลุ่มแพลทินัม (PGM) ที่ใช้หลักในเครื่องฟอกไอเสียรถยนต์เบนซิน/ไฮบริด อิเล็กทรอนิกส์ และอุปกรณ์การแพทย์',
    productsThai:
      'ปัจจัยขับเคลื่อนหลัก: อุปทานจากรัสเซียและแอฟริกาใต้, ยอดขายรถไฮบริดทั่วโลก และสต็อกโลหะในตลาดล่วงหน้า',
    strengthsThai: [
      'ความต้องการจากรถยนต์ไฮบริดยังคงสูงทั่วโลก',
      'การแกว่งตัวแรงสร้างจังหวะสวิงเทรดระยะสั้น-กลางได้ดี',
    ],
    strategyThai: 'เหมาะสำหรับเทรดเดอร์ที่รับความผันผวนสูงได้ โดยคุมจุด Stop-Loss อย่างเคร่งครัด',
  },
  {
    id: 'OANDA:XCUUSD',
    symbol: 'XCUUSD',
    yahooSym: 'HG=F',
    nameThai: 'ทองแดงโลก (Copper — แร่ AI & EV)',
    exchange: 'COPPER SPOT',
    logoid: 'metal/copper',
    sector: 'Industrial Metals',
    newsQuery: 'Copper price HG=F ทองแดงโลก',
    popularityRank: 950_000_000_000,
    aboutThai:
      'ทองแดง (Copper — "Dr. Copper") คือแร่โลหะอุตสาหกรรมหัวใจหลักของโครงข่ายไฟฟ้า, AI Data Center, รถยนต์ไฟฟ้า (EV) และพลังงานหมุนเวียน ใช้สะท้อนความแข็งแกร่งเศรษฐกิจโลก',
    productsThai:
      'ปัจจัยขับเคลื่อนหลัก: การขยาย AI Data Center, โครงสร้างพื้นฐานกริดไฟฟ้า, มาตรการกระตุ้นเศรษฐกิจจีน และอุปทานเหมืองชิลี/เปรู',
    strengthsThai: [
      'ได้รับอานิสงส์ระยะยาวจากการสร้าง AI Data Center และโครงข่าย EV',
      'เป็นดัชนีชี้นำวัฏจักรเศรษฐกิจโลกที่แม่นยำ',
      'เหมืองทองแดงขนาดใหญ่เปิดใหม่ใช้เวลานานกว่า 10 ปี ทำให้อุปทานตึงตัว',
    ],
    strategyThai: 'เหมาะสำหรับถือตามรอบขาขึ้นเศรษฐกิจและธีม AI/ไฟฟ้า โดยทยอยเก็บเมื่อย่อทดสอบแนวรับ',
  },
  {
    id: 'COMEX:ALI1!',
    symbol: 'ALUMINUM',
    yahooSym: 'ALI=F',
    nameThai: 'อะลูมิเนียมโลก (Aluminum Futures)',
    exchange: 'COMEX',
    logoid: 'metal/aluminum',
    sector: 'Industrial Metals',
    newsQuery: 'Aluminum futures price LME COMEX อะลูมิเนียม',
    popularityRank: 920_000_000_000,
    aboutThai:
      'อะลูมิเนียม (Aluminum) เป็นโลหะเบาที่มีการใช้งานกว้างขวางที่สุดในอุตสาหกรรมอากาศยาน โครงสร้างรถยนต์ไฟฟ้า บรรจุภัณฑ์ และการก่อสร้างสมัยใหม่',
    productsThai:
      'ปัจจัยขับเคลื่อนหลัก: ต้นทุนพลังงานไฟฟ้าในการถลุง, โควตาการผลิตในจีน และสต็อกโลหะในคลัง LME/COMEX',
    strengthsThai: [
      'ความต้องการใช้ทดแทนเหล็กในรถ EV เพื่อลดน้ำหนักรถเพิ่มขึ้นต่อเนื่อง',
      'ราคาตอบสนองชัดต่อวัฏจักรต้นทุนพลังงานและภาคการผลิตโลก',
    ],
    strategyThai: 'ใช้ดูรอบสินค้าโภคภัณฑ์อุตสาหกรรมและเทรดตามกรอบแนวรับ-แนวต้านหลัก',
  },
  {
    id: 'NYMEX:CL1!',
    symbol: 'WTI',
    yahooSym: 'CL=F',
    nameThai: 'น้ำมันดิบ WTI สหรัฐฯ (WTI Crude Oil)',
    exchange: 'NYMEX',
    logoid: 'crude-oil',
    sector: 'Energy Commodities',
    newsQuery: 'WTI Crude Oil price CL=F ราคาน้ำมันดิบโลก',
    popularityRank: 970_000_000_000,
    aboutThai:
      'น้ำมันดิบเวสต์เท็กซัส (WTI Crude Oil) คือมาตรฐานอ้างอิงราคาพลังงานหลักของสหรัฐฯ และโลก มีอิทธิพลโดยตรงต่อเงินเฟ้อ ต้นทุนขนส่ง และหุ้นกลุ่มพลังงาน',
    productsThai:
      'ปัจจัยขับเคลื่อนหลัก: มติกำลังการผลิตของกลุ่ม OPEC+, สต็อกน้ำมันดิบสหรัฐฯ (EIA รายสัปดาห์) และสถานการณ์ตะวันออกกลาง',
    strengthsThai: [
      'สภาพคล่องสูงมากและเคลื่อนไหวชัดเจนตามข่าวเศรษฐกิจและสต็อกน้ำมัน',
      'เป็นเครื่องมือช่วยป้องกันความเสี่ยงเงินเฟ้อด้านพลังงาน',
    ],
    strategyThai: 'จับตาประกาศสต็อกน้ำมัน EIA ทุกคืนวันพุธ และเทรดในกรอบโซนแนวรับ-แนวต้านสำคัญ',
  },
  {
    id: 'OANDA:NATGASUSD',
    symbol: 'NATGAS',
    yahooSym: 'NG=F',
    nameThai: 'ก๊าซธรรมชาติโลก (Natural Gas)',
    exchange: 'ENERGY SPOT',
    logoid: 'natural-gas',
    sector: 'Energy Commodities',
    newsQuery: 'Natural Gas price NG=F ก๊าซธรรมชาติ',
    popularityRank: 910_000_000_000,
    aboutThai:
      'ก๊าซธรรมชาติ (Natural Gas) เป็นเชื้อเพลิงหลักในการผลิตไฟฟ้าทั่วโลก โดยเฉพาะโรงไฟฟ้าที่รองรับการใช้พลังงานมหาศาลของ AI Data Center และการทำความร้อนช่วงฤดูหนาว',
    productsThai:
      'ปัจจัยขับเคลื่อนหลัก: สภาพอากาศฤดูหนาว/ร้อนในสหรัฐฯ-ยุโรป, ปริมาณส่งออก LNG และรายงานสต็อกก๊าซ EIA',
    strengthsThai: [
      'ได้แรงหนุนเชิงโครงสร้างจากการผลิตไฟฟ้าป้อน AI Data Center',
      'มีรอบฤดูกาล (Seasonality) และกรอบการแกว่งที่ชัดเจน',
    ],
    strategyThai: 'ความผันผวนสูงมาก ควรแบ่งไม้เล็กและวาง Stop-Loss เชิงโครงสร้างเสมอ',
  },
  {
    id: 'ICEEUR:BRN1!',
    symbol: 'BRENT',
    yahooSym: 'BZ=F',
    nameThai: 'น้ำมันดิบเบรนท์ (Brent Crude Oil)',
    exchange: 'ICE EUROPE',
    logoid: 'crude-oil',
    sector: 'Energy Commodities',
    newsQuery: 'Brent Crude Oil price BZ=F ราคาน้ำมันเบรนท์',
    popularityRank: 975_000_000_000,
    aboutThai:
      'น้ำมันดิบเบรนท์ (Brent Crude) คือเกณฑ์อ้างอิงราคาน้ำมันดิบหลักของโลกมากกว่า 60% รวมถึงราคาน้ำมันขายปลีกในไทยและเอเชีย',
    productsThai:
      'ปัจจัยขับเคลื่อนหลัก: โควตาการผลิต OPEC+, ความต้องการพลังงานเอเชีย-ยุโรป และสถานการณ์ภูมิรัฐศาสตร์ตะวันออกกลาง',
    strengthsThai: [
      'เป็นเกณฑ์อ้างอิงราคาพลังงานที่สะท้อนตลาดโลกโดยตรง',
      'สภาพคล่องสูงมากและสอดคล้องกับราคาน้ำมันในประเทศไทย',
    ],
    strategyThai: 'ติดตามส่วนต่าง Brent-WTI และมติกลุ่ม OPEC+ เพื่อจับจังหวะเทรดตามรอบ',
  },
  {
    id: 'NYMEX:RB1!',
    symbol: 'RBOB',
    yahooSym: 'RB=F',
    nameThai: 'น้ำมันเบนซินโลก (RBOB Gasoline)',
    exchange: 'NYMEX',
    logoid: 'gasoline',
    sector: 'Energy Commodities',
    newsQuery: 'RBOB Gasoline futures price น้ำมันเบนซินโลก',
    popularityRank: 895_000_000_000,
    aboutThai:
      'น้ำมันเบนซิน RBOB ล่วงหน้าในตลาด NYMEX ใช้สะท้อนความต้องการเดินทางของสหรัฐฯ และค่าการกลั่น (Crack Spread) ของโรงกลั่นทั่วโลก',
    productsThai:
      'ปัจจัยขับเคลื่อนหลัก: ฤดูกาลขับขี่ช่วงฤดูร้อนสหรัฐฯ, กำลังการกลั่น และสต็อกเบนซิน EIA',
    strengthsThai: [
      'สะท้อนทิศทางค่าการกลั่น (GRM) ของหุ้นโรงกลั่นได้แม่นยำ',
      'มีรอบฤดูกาลชัดเจนช่วงก่อนและระหว่างฤดูร้อนสหรัฐฯ',
    ],
    strategyThai: 'ใช้ติดตามแนวโน้มเงินเฟ้อฝั่งเชื้อเพลิงและกลุ่มหุ้นโรงกลั่น',
  },
  {
    id: 'NYMEX:HO1!',
    symbol: 'HEATINGOIL',
    yahooSym: 'HO=F',
    nameThai: 'น้ำมันดีเซล / ความร้อน (ULSD Heating Oil)',
    exchange: 'NYMEX',
    logoid: 'diesel',
    sector: 'Energy Commodities',
    newsQuery: 'Heating Oil ULSD futures price น้ำมันดีเซลโลก',
    popularityRank: 890_000_000_000,
    aboutThai:
      'น้ำมันดีเซลกำมะถันต่ำ / น้ำมันทำความร้อน (NY Harbor ULSD) เป็นตัวแทนต้นทุนโลจิสติกส์ การขนส่งทางบก และพลังงานฤดูหนาว',
    productsThai:
      'ปัจจัยขับเคลื่อนหลัก: ภาคการขนส่งอุตสาหกรรม, อากาศฤดูหนาวซีกโลกเหนือ และกำลังการกลั่นดีเซลโลก',
    strengthsThai: [
      'สะท้อนภาคการผลิตและการขนส่งจริงของเศรษฐกิจโลก',
      'เชื่อมโยงโดยตรงกับค่าการกลั่นดีเซลในเอเชีย',
    ],
    strategyThai: 'เทรดตามแนวโน้มพลังงานโลกควบคู่รายงานสต็อกกลั่นประจำสัปดาห์',
  },
  {
    id: 'CBOT:ZW1!',
    symbol: 'WHEAT',
    yahooSym: 'ZW=F',
    nameThai: 'ข้าวสาลีโลก (CBOT Wheat)',
    exchange: 'CBOT',
    logoid: 'commodity/wheat',
    sector: 'Agricultural Commodities',
    newsQuery: 'Wheat futures price CBOT ZW=F ข้าวสาลีโลก',
    popularityRank: 880_000_000_000,
    aboutThai:
      'ข้าวสาลีล่วงหน้า (CBOT Wheat) เป็นสินค้าเกษตรธัญพืชหลักของอาหารโลก ราคามีความไวสูงต่อสภาพอากาศ ภัยแล้ง และเส้นทางส่งออกทะเลดำ',
    productsThai:
      'ปัจจัยขับเคลื่อนหลัก: รายงานอุปสงค์-อุปทาน USDA WASDE, สภาพอากาศเพาะปลูก และโควตาส่งออก',
    strengthsThai: [
      'ช่วยกระจายความเสี่ยงพอร์ตออกจากตลาดหุ้นและเทคโนโลยี',
      'มีจุดกลับตัวทางเทคนิคที่ชัดเจนเมื่อเกิดภาวะอุปทานตึงตัว',
    ],
    strategyThai: 'เหมาะสำหรับสวิงเทรดตามรอบรายงาน USDA และฤดูกาลเพาะปลูก',
  },
  {
    id: 'CBOT:ZC1!',
    symbol: 'CORN',
    yahooSym: 'ZC=F',
    nameThai: 'ข้าวโพดโลก (CBOT Corn)',
    exchange: 'CBOT',
    logoid: 'commodity/corn',
    sector: 'Agricultural Commodities',
    newsQuery: 'Corn futures price CBOT ZC=F ข้าวโพดโลก',
    popularityRank: 875_000_000_000,
    aboutThai:
      'ข้าวโพด (CBOT Corn) เป็นพืชเศรษฐกิจสำคัญทั้งในอุตสาหกรรมอาหารสัตว์และพลังงานชีวภาพ (Ethanol) มีปริมาณซื้อขายสูงที่สุดในกลุ่มธัญพืช',
    productsThai:
      'ปัจจัยขับเคลื่อนหลัก: พื้นที่เพาะปลูกสหรัฐฯ-บราซิล, ความต้องการเอทานอล และต้นทุนอาหารสัตว์โลก',
    strengthsThai: [
      'สภาพคล่องสูงมากในกลุ่มสินค้าเกษตร',
      'เชื่อมโยงกับทั้งอุตสาหกรรมอาหารและพลังงานชีวภาพ',
    ],
    strategyThai: 'ติดตามกรอบแนวรับ-แนวต้านหลักและฤดูเก็บเกี่ยวช่วงไตรมาส 3-4',
  },
  {
    id: 'CBOT:ZS1!',
    symbol: 'SOYBEANS',
    yahooSym: 'ZS=F',
    nameThai: 'ถั่วเหลืองโลก (CBOT Soybeans)',
    exchange: 'CBOT',
    logoid: 'commodity/soybean',
    sector: 'Agricultural Commodities',
    newsQuery: 'Soybeans futures price CBOT ZS=F ถั่วเหลืองโลก',
    popularityRank: 870_000_000_000,
    aboutThai:
      'ถั่วเหลืองล่วงหน้า (CBOT Soybeans) เป็นวัตถุดิบหลักของน้ำมันพืช กากถั่วเหลืองอาหารสัตว์ และไบโอดีเซล มีจีนเป็นผู้นำเข้ารายใหญ่ที่สุดของโลก',
    productsThai:
      'ปัจจัยขับเคลื่อนหลัก: ยอดนำเข้าจากจีน, ผลผลิตบราซิล-สหรัฐฯ และทิศทางต้นทุนอาหารสัตว์',
    strengthsThai: [
      'สะท้อนต้นทุนของหุ้นกลุ่มอาหารและเกษตรในไทย (เช่น CPF, TVO)',
      'ตอบสนองชัดเจนต่อรายงานสต็อกโลกและค่าเงินดอลลาร์',
    ],
    strategyThai: 'ใช้เป็นทั้งตัวเทรดสินค้าเกษตรและอินดิเคเตอร์เช็กต้นทุนหุ้นกลุ่มอาหาร',
  },
  {
    id: 'ICEUS:KC1!',
    symbol: 'COFFEE',
    yahooSym: 'KC=F',
    nameThai: 'กาแฟอาราบิก้าโลก (Arabica Coffee)',
    exchange: 'ICE US',
    logoid: 'commodity/coffee',
    sector: 'Agricultural Commodities',
    newsQuery: 'Arabica Coffee futures price KC=F กาแฟโลก',
    popularityRank: 865_000_000_000,
    aboutThai:
      'กาแฟอาราบิก้า (ICE Arabica Coffee) เป็นสินค้าโภคภัณฑ์ Soft Commodity ยอดนิยมที่มีความผันผวนสูงตามสภาพอากาศในบราซิลและโคลอมเบีย',
    productsThai:
      'ปัจจัยขับเคลื่อนหลัก: ปริมาณฝนและภัยแล้งในบราซิล, สต็อกกาแฟรับรองของ ICE และค่าเงินเรียลบราซิล',
    strengthsThai: [
      'มีเทรนด์ระยะกลางที่แรงและชัดเจนเมื่อเกิดความผันผวนทางอากาศ',
      'ช่วยกระจายพอร์ตด้วยค่าสหสัมพันธ์ต่ำกับหุ้นเทคโนโลยี',
    ],
    strategyThai: 'เน้นเทรดตามเทรนด์หลักและคุมความเสี่ยงด้วยขนาดไม้ที่เหมาะสม',
  },
  {
    id: 'ICEUS:SB1!',
    symbol: 'SUGAR',
    yahooSym: 'SB=F',
    nameThai: 'น้ำตาลทรายดิบโลก (Sugar #11)',
    exchange: 'ICE US',
    logoid: 'commodity/sugar',
    sector: 'Agricultural Commodities',
    newsQuery: 'Sugar 11 futures price SB=F ราคาน้ำตาลโลก',
    popularityRank: 860_000_000_000,
    aboutThai:
      'น้ำตาลทรายดิบโลก (ICE Sugar #11) เป็นดัชนีอ้างอิงราคาน้ำตาลส่งออกสำคัญของโลก รวมถึงอุตสาหกรรมน้ำตาลของไทย (KBS, KSL, BRR)',
    productsThai:
      'ปัจจัยขับเคลื่อนหลัก: ผลผลิตอ้อยบราซิล-อินเดีย-ไทย และสัดส่วนการนำอ้อยไปผลิตเอทานอลเทียบกับน้ำตาล',
    strengthsThai: [
      'เชื่อมโยงโดยตรงกับหุ้นกลุ่มน้ำตาลและเครื่องดื่มในตลาดหุ้นไทย',
      'มีรอบวัฏจักรสินค้าเกษตรที่อ่านแนวโน้มได้ชัดเจน',
    ],
    strategyThai: 'เหมาะสำหรับจับรอบเทรดควบคู่การติดตามหุ้นกลุ่มน้ำตาลไทย',
  },
  {
    id: 'ICEUS:CC1!',
    symbol: 'COCOA',
    yahooSym: 'CC=F',
    nameThai: 'โกโก้โลก (ICE Cocoa)',
    exchange: 'ICE US',
    logoid: 'cocoa',
    sector: 'Agricultural Commodities',
    newsQuery: 'Cocoa futures price CC=F โกโก้โลก',
    popularityRank: 855_000_000_000,
    aboutThai:
      'โกโก้ล่วงหน้า (ICE Cocoa) เป็นวัตถุดิบหลักของอุตสาหกรรมช็อกโกแลตและขนมหวานโลก โดยมากกว่า 60% ของผลผลิตมาจากแอฟริกาตะวันตก',
    productsThai:
      'ปัจจัยขับเคลื่อนหลัก: ผลผลิตจากไอวอรีโคสต์และกานา, โรคพืช และสต็อกโกโก้โลก',
    strengthsThai: [
      'เป็นสินค้าโภคภัณฑ์ที่มีโมเมนตัมแรงเมื่อเกิดภาวะขาดแคลนอุปทาน',
      'เคลื่อนไหวเป็นอิสระจากดัชนีหุ้นหลัก',
    ],
    strategyThai: 'ความผันผวนสูง ควรใช้จุด Stop-Loss ตาม ATR เสมอ',
  },
  {
    id: 'ICEUS:CT1!',
    symbol: 'COTTON',
    yahooSym: 'CT=F',
    nameThai: 'ฝ้ายโลก (Cotton #2)',
    exchange: 'ICE US',
    logoid: 'commodity/cotton',
    sector: 'Agricultural Commodities',
    newsQuery: 'Cotton futures price CT=F ราคาฝ้ายโลก',
    popularityRank: 850_000_000_000,
    aboutThai:
      'ฝ้ายล่วงหน้า (ICE Cotton #2) เป็นวัตถุดิบสำคัญในอุตสาหกรรมสิ่งทอและเครื่องนุ่งห่มโลก สะท้อนกำลังซื้อผู้บริโภคและต้นทุนเสื้อผ้า',
    productsThai:
      'ปัจจัยขับเคลื่อนหลัก: ผลผลิตฝ้ายสหรัฐฯ-อินเดีย-จีน และความต้องการผลิตสิ่งทอทั่วโลก',
    strengthsThai: [
      'ช่วยกระจายความเสี่ยงในกลุ่มสินค้าเกษตรและวัตถุดิบอุตสาหกรรม',
      'มีกรอบการเคลื่อนไหวเชิงเทคนิคที่ค่อนข้างสม่ำเสมอ',
    ],
    strategyThai: 'เน้นดูสัญญาณกลับตัวบริเวณแนวรับ-แนวต้านหลักและ EMA50',
  },
];

export const MINERAL_BY_ID = new Map<string, MineralCommodityConfig>(
  MINERAL_COMMODITIES.map((c) => [c.id, c])
);
export const MINERAL_BY_SYMBOL = new Map<string, MineralCommodityConfig>(
  MINERAL_COMMODITIES.map((c) => [c.symbol.toUpperCase(), c])
);

export function getMineralConfig(
  idOrSymbol: string
): MineralCommodityConfig | undefined {
  return (
    MINERAL_BY_ID.get(idOrSymbol) ||
    MINERAL_BY_SYMBOL.get(idOrSymbol.toUpperCase())
  );
}
