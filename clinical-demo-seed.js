/**
 * 임상 데모 카드 팩 — app-common.js보다 먼저 로드
 * 강제 적용: 아무 화면 URL에 ?seed=clinical 추가
 */
window.CANOPY_CLINICAL_DEMO_PACK = [
  {
    id: "card-afib",
    specialty: "Cardiology",
    title: "심방세동",
    subtitle: "(Atrial Fibrillation)",
    category: "disease",
    note:
      "진단: 심전도상 P파 소실, 불규칙한 R-R 간격\n\n뇌졸중 위험도(CHA2DS2-VASc)에 따라 항응고치료 결정",
    errorNote:
      "판막성 심방세동(기계판막, 중등도 이상 승모판 협착증)은 NOAC 사용 불가, 반드시 와파린 처방.",
    contraNote: "혈역학적 불안정 시 약물 투여 지연 금지 (즉각 직류심율동전환 시행).",
    connections: [
      {
        target: "CHA2DS2-VASc 점수",
        context: "심방세동 환자의 뇌졸중 위험도를 평가하여 항응고제 사용 여부 결정",
        type: "진단",      },
    ],
  },
  {
    id: "card-wpw",
    specialty: "Cardiology",
    title: "조기흥분증후군",
    subtitle: "(WPW Syndrome)",
    category: "disease",
    note:
      "진단: 짧은 PR 간격 (0.12초 미만), 넓은 QRS파, 델타파(Delta wave)\n\n근본 치료는 전파주파수 전극도자 절제술(RFCA)",
    errorNote:
      "심방세동이 동반된 WPW 증후군에서 방실결절 차단제를 투여하면 부전도로로 전도가 집중되어 치명적인 심실세동 유발.",
    contraNote: "방실결절 차단제 (베라파밀, 딜티아젬, 디고신, 베타차단제)",
    connections: [
      {
        target: "베라파밀 (Verapamil / Non-DHP CCB)",
        context: "심방세동 동반 WPW 환자에게 투여 시 치명적 부정맥 유발 우려",
        type: "금기",      },
    ],
  },
  {
    id: "card-stemi",
    specialty: "Cardiology",
    title: "급성 ST분절 상승 심근경색",
    subtitle: "(STEMI)",
    category: "disease",
    note:
      "진단: 2개 이상 인접 유도 ST분절 상승, 심근 마커 상승\n\n치료: 증상 발현 12시간 이내, 병원 도착 후 90분 이내 1차 PCI 시행 목표",
    errorNote: "하벽 심근경색 소견 시 우심실 경색 동반 여부를 우측 흉부 유도(V4R)로 반드시 확인 필수.",
    contraNote: "우심실 경색 의심 시 니트로글리세린 투여 금기.",
    connections: [
      {
        target: "경피적관상동맥중재술 (PCI)",
        context: "관상동맥 폐색을 물리적으로 개통시키는 1차 최우선 치료법",
        type: "치료",      },
    ],
  },
  {
    id: "card-hfref",
    specialty: "Cardiology",
    title: "박출률 감소 심부전",
    subtitle: "(HFrEF)",
    category: "disease",
    note:
      "진단: 심초음파상 좌심실 박출률 40% 이하\n\n1차 표준 약제: ARNI, 베타차단제, 염류코르티코이드 수용체 길항제(MRA), SGLT2 억제제",
    errorNote: "급성 비대상성 심부전(폐부종 동반 급성기) 상태일 때는 베타차단제 신규 투여 및 증량 금지.",
    contraNote: "양측성 신동맥 협착 시 ACEI/ARB 금기.",
    connections: [
      {
        target: "심초음파 (Echocardiography)",
        context: "심장 구조 및 좌심실 박출률(LVEF)을 평가하여 HFrEF 확진",
        type: "진단",      },
    ],
  },
  {
    id: "card-variant-angina",
    specialty: "Cardiology",
    title: "변이형 협심증",
    subtitle: "(Variant Angina)",
    category: "disease",
    note:
      "원인: 관상동맥 연축으로 인한 휴식기 흉통 (주로 새벽/아침)\n\n진단: 흉통 발생 시 일시적인 ST분절 상승 소견",
    errorNote:
      "일반 운동부하검사에서 정상으로 나오는 경우가 많으므로 에르고노빈 유발 검사로 확진 필요.",
    contraNote: "비선택적 베타차단제.",
    connections: [
      {
        target: "관상동맥조영술 (CAG)",
        context: "CAG 도중 에르고노빈을 투여하여 관상동맥 연축을 인위적으로 유발해 진단",
        type: "진단",      },
    ],
  },
  {
    id: "card-ecg",
    specialty: "Cardiology",
    title: "심전도",
    subtitle: "(ECG)",
    category: "diagnosis",
    note:
      "심장의 전기적 활동을 기록하는 1차 비침습적 진단 도구\n\n부정맥, 허혈성 심질환 판별에 필수적",
    errorNote: "심전도 소견이 정상이라고 해서 급성 심근경색을 100% 배제할 수 없음 (심근 마커 병행 필수).",
    contraNote: "명확한 근거 없음.",
    connections: [
      {
        target: "조기흥분증후군 (WPW Syndrome)",
        context: "델타파 및 짧은 PR 간격 소견을 심전도를 통해 직접 확인",
        type: "진단",      },
    ],
  },
  {
    id: "card-cha2ds2",
    specialty: "Cardiology",
    title: "CHA2DS2-VASc 점수",
    subtitle: "",
    category: "diagnosis",
    note: `| 항목 | 기준 | 점수 |
| :--- | :--- | :--- |
| C | 심부전 | 1 |
| H | 고혈압 | 1 |
| A2 | 나이 75세 이상 | 2 |
| D | 당뇨병 | 1 |
| S2 | 뇌졸중/TIA 과거력 | 2 |
| V | 혈관질환 | 1 |
| A | 나이 65-74세 | 1 |
| Sc | 여성 | 1 |

평가: 총점 합산 후 남성 2점, 여성 3점 이상 시 NOAC 권고`,
    errorNote: "성별 점수(여성 1점) 단독 항목만으로는 항응고치료를 시작하지 않음.",
    contraNote: "명확한 근거 없음 (평가 도구).",
    connections: [
      {
        target: "심방세동",
        context: "심방세동 환자에서 필수적으로 수행해야 하는 뇌졸중 위험도 평가 도구",
        type: "진단",      },
    ],
  },
  {
    id: "card-echo",
    specialty: "Cardiology",
    title: "심초음파",
    subtitle: "(Echocardiography)",
    category: "diagnosis",
    note:
      "심장의 구조, 판막 기능, 심실 박출률(LVEF) 시각적 평가\n\n심부전 분류(HFrEF vs HFpEF)의 핵심 기준",
    errorNote: "급성 흉통 환자에서 심초음파 벽운동 장애 소견만으로 STEMI를 확진하지 않음 (심전도 우선).",
    contraNote: "명확한 근거 없음.",
    connections: [
      {
        target: "박출률 감소 심부전 (HFrEF)",
        context: "좌심실 박출률 40% 이하 여부를 확인하여 질환 진단",
        type: "진단",      },
    ],
  },
  {
    id: "card-troponin",
    specialty: "Cardiology",
    title: "심근 트로포닌",
    subtitle: "(Cardiac Troponin)",
    category: "diagnosis",
    note:
      "심근 손상을 반영하는 가장 특이적이고 민감한 혈액 바이오마커\n\n증상 발현 후 수시간 내 상승하여 최대 1-2주 지속됨",
    errorNote: "심부전, 신부전, 폐색전증에서도 상승할 수 있으므로 임상 양상과 심전도 종합 판단 필요.",
    contraNote: "명확한 근거 없음.",
    connections: [
      {
        target: "급성 ST분절 상승 심근경색 (STEMI)",
        context: "심전도 변화와 함께 트로포닌 상승을 확인하여 심근 손상을 최종 확진",
        type: "진단",      },
    ],
  },
  {
    id: "card-cag",
    specialty: "Cardiology",
    title: "관상동맥조영술",
    subtitle: "(CAG)",
    category: "diagnosis",
    note:
      "요골/대퇴동맥을 통해 카테터를 삽입, 조영제를 쏘아 관상동맥 협착 정도를 직접 확인\n\n에르고노빈(Ergonovine) 유발 검사 병행 가능",
    errorNote: "조영제 신독성 우려 환자의 경우 시술 전후 충분한 수액 공급(Hydration)이 가장 확실한 예방법.",
    contraNote: "중증 조영제 알레르기, 비가역적 중증 신부전.",
    connections: [
      {
        target: "변이형 협심증 (Variant Angina)",
        context: "CAG 도중 에르고노빈을 투여하여 관상동맥 연축을 인위적으로 유발해 진단",
        type: "진단",      },
    ],
  },
  {
    id: "card-pci",
    specialty: "Cardiology",
    title: "경피적관상동맥중재술",
    subtitle: "(PCI)",
    category: "treatment",
    note:
      "좁아지거나 막힌 관상동맥에 풍선이나 스텐트를 삽입해 물리적으로 혈류 재개\n\nSTEMI 환자의 핵심 생존율 향상 술기",
    errorNote: "시술 후 스텐트 혈전증 예방을 위해 이중항혈소판요법(DAPT) 반드시 처방 및 유지 확인.",
    contraNote: "출혈 성향이 극도로 높은 환자.",
    connections: [
      {
        target: "급성 ST분절 상승 심근경색 (STEMI)",
        context: "허혈성 심근 손상을 막기 위한 가장 확실한 혈류 개통 치료",
        type: "치료",      },
    ],
  },
  {
    id: "card-beta-blocker",
    specialty: "Cardiology",
    title: "베타차단제",
    subtitle: "(Beta-blocker)",
    category: "treatment",
    note:
      "교감신경 차단으로 심박수 저하, 심근 산소 요구량 감소 유도\n\n심부전(안정기), 협심증 등 심장 질환 전반에 광범위하게 사용",
    errorNote: "천식이나 중증 만성폐쇄성폐질환(COPD) 환자에게 비선택적 베타차단제 사용 시 기관지 수축 유발.",
    contraNote: "2도 이상의 방실 차단, 심한 서맥, 변이형 협심증.",
    connections: [
      {
        target: "박출률 감소 심부전 (HFrEF)",
        context: "안정화된 심부전 환자의 생존율을 높이는 1차 표준 약제",
        type: "치료",      },
    ],
  },
  {
    id: "card-verapamil",
    specialty: "Cardiology",
    title: "베라파밀",
    subtitle: "(Verapamil / Non-DHP CCB)",
    category: "treatment",
    note:
      "심장 선택성이 높은 칼슘통로차단제로 심박수 제어 효과가 우수함\n\n심방세동의 맥박수 조절 및 변이형 협심증 치료에 사용",
    errorNote: "심기능 억제 작용이 강하므로, 이미 심장 수축력이 떨어진 심부전 환자에게는 증상 악화 우려.",
    contraNote: "박출률 감소 심부전(HFrEF), 조기흥분증후군(WPW) 동반 심방세동 환자.",
    connections: [
      {
        target: "조기흥분증후군 (WPW Syndrome)",
        context: "WPW 증후군 관련 치명적 부작용을 유발할 수 있는 대표적 약물",
        type: "금기",      },
    ],
  },
  {
    id: "card-noac",
    specialty: "Cardiology",
    title: "NOAC",
    subtitle: "(신규 경구용 항응고제)",
    category: "treatment",
    note:
      "아픽사반, 리바록사반, 다비가트란 등\n\n와파린과 달리 정기적 혈액응고검사(PT INR) 모니터링이 불필요하여 편의성 높음",
    errorNote: "신기능 저하(CrCl 15~30 미만) 환자에서는 약제별 용량 조절 또는 금기 지침 확인 필수.",
    contraNote: "중증 신부전, 인공기계판막 치환술, 중등도 이상 승모판 협착증.",
    connections: [
      {
        target: "CHA2DS2-VASc 점수",
        context: "평가 점수가 기준치 이상일 때 혈전 예방을 위해 투여하는 핵심 약제",
        type: "치료",      },
    ],
  },
  {
    id: "card-dapt",
    specialty: "Cardiology",
    title: "이중항혈소판요법",
    subtitle: "(DAPT)",
    category: "treatment",
    note:
      "아스피린과 P2Y12 억제제(클로피도그렐, 티카그렐러 등) 병용 요법\n\n스텐트 시술 후 발생하는 치명적인 스텐트 내 혈전 생성 억제 목적",
    errorNote:
      "티카그렐러/프라수그렐은 효과가 강력하지만 출혈 위험이 높으므로, 과거 뇌졸중 병력자에게 투여 주의 및 금기.",
    contraNote: "활동성 출혈 질환 동반자.",
    connections: [
      {
        target: "경피적관상동맥중재술 (PCI)",
        context: "PCI 시술이 끝난 후 치료 효과를 유지하기 위해 필수로 이어지는 약물 요법",
        type: "치료",      },
    ],
  },
  {
    id: "card-copd",
    specialty: "Pulmonology",
    title: "만성폐쇄성폐질환",
    subtitle: "(COPD)",
    category: "disease",
    note:
      "진단: 기관지확장제 투여 후 폐기능검사상 FEV1/FVC 0.7 미만 (비가역적 기류 제한)\n\n주요 증상: 만성 기침, 가래, 활동 시 호흡곤란 (주 원인은 흡연)\n\n치료: 증상 완화 및 악화 예방을 위해 지속성 기관지확장제 (LAMA, LABA) 흡입제 우선 사용",
    errorNote:
      "급성 악화 시 고농도 산소를 투여하면 이산화탄소 혼수 (CO2 narcosis) 위험이 있으므로, 목표 산소포화도를 일반 환자보다 낮은 88~92%로 유지해야 함.",
    contraNote: "비선택적 베타차단제 (기관지 수축 유발 우려).",
    connections: [
      {
        target: "베타차단제 (Beta-blocker)",
        context:
          "심부전/협심증 약물인 비선택적 베타차단제 투여 시 COPD 환자의 치명적인 기관지 연축 유발.",
        type: "금기",      },
    ],
  },
  {
    id: "card-pft",
    specialty: "Pulmonology",
    title: "폐기능검사",
    subtitle: "(PFT)",
    category: "diagnosis",
    note:
      "호흡기 질환을 폐쇄성 (천식, COPD)과 제한성 (간질성 폐질환) 패턴으로 감별하는 1차 확진 검사\n\n천식 진단 기준: 기관지확장제(SABA) 흡입 15분 후 FEV1이 12% 이상이면서 200mL 이상 증가 (가역성 증명)",
    errorNote:
      "검사 전 환자가 이미 속효성 기관지확장제를 사용하고 오면 가역성 평가가 부정확해지므로, 검사 전 일정 시간 약물 중단을 복약지도해야 함.",
    contraNote:
      "최근 1개월 이내의 심근경색, 불안정형 협심증 환자 (강제 호기로 인한 흉강 내압 상승이 심장에 부담을 줌).",
    connections: [
      {
        target: "만성폐쇄성폐질환 (COPD)",
        context: "FEV1/FVC 0.7 미만의 수치를 확인하여 질환을 확진하는 필수 진단 도구.",
        type: "진단",      },
    ],
  },
  {
    id: "card-ics",
    specialty: "Pulmonology",
    title: "흡입성 코르티코스테로이드",
    subtitle: "(ICS)",
    category: "treatment",
    note:
      "천식(Asthma) 환자의 기도 염증을 억제하는 가장 기본적인 유지 치료제\n\nCOPD 환자에서는 혈중 호산구(Eosinophil) 수치가 높거나 잦은 악화 병력이 있을 때 추가함",
    errorNote:
      "사용 후 입안을 물로 헹구거나 양치하지 않으면 구강 내 면역 저하로 인해 구강 칸디다증(아구창)이나 쉰 목소리가 발생하므로 주의.",
    contraNote: "급성 천식 발작 시 단독 사용 금지 (신속한 기류 개선을 위해 속효성 기관지확장제를 우선 사용해야 함).",
    connections: [
      {
        target: "만성폐쇄성폐질환 (COPD)",
        context: "단순 증상 완화가 아닌, 급성 악화가 잦은 고위험군 COPD 환자의 예방 목적으로 추가 처방.",
        type: "치료",      },
    ],
  },
  {
    id: "card-ra",
    specialty: "Rheumatology",
    title: "류마티스 관절염",
    subtitle: "(Rheumatoid Arthritis)",
    category: "disease",
    note:
      "진단 특징: 다발성, 대칭성 소관절 침범, 1시간 이상 지속되는 조조강직\n\n자가항체: 항CCP 항체 (Anti-CCP Ab) 양성 (민감도 및 특이도가 높음)",
    errorNote:
      "골관절염(OA)이 주로 손가락 끝마디인 원위지관절(DIP)을 침범하는 것과 달리, 류마티스 관절염은 근위지관절(PIP)과 중수지관절(MCP)을 주로 침범함.",
    contraNote:
      "활동성 결핵이나 B/C형 간염 동반 환자에게 생물학적 제제 (TNF-a 억제제 등) 투여 지연 및 사전 치료 필수.",
    connections: [
      {
        target: "메토트렉세이트 (MTX)",
        context: "진단 직후 관절의 비가역적 파괴를 막기 위해 지체 없이 투여를 시작해야 하는 1차 치료제.",
        type: "치료",      },
    ],
  },
  {
    id: "card-sle",
    specialty: "Rheumatology",
    title: "전신홍반루푸스",
    subtitle: "(SLE)",
    category: "disease",
    note:
      "주로 가임기 여성 호발. 뺨의 나비 모양 홍반, 광과민성, 관절통 등 전신 증상 발현\n\n확진 항체: 항핵항체 (ANA) 양성, Anti-dsDNA 항체 및 Anti-Sm 항체 양성",
    errorNote:
      "루푸스 신염 (Lupus nephritis)이 환자의 예후를 결정짓는 가장 치명적인 합병증이므로, SLE 진단 시 증상이 없어도 반드시 소변검사(단백뇨, 혈뇨)를 시행해야 함.",
    contraNote: "질병 활성도가 높은 상태에서의 임신 (유산 및 악화 위험).",
    connections: [
      {
        target: "항핵항체 (ANA) 검사",
        context: "루푸스가 의심될 때 가장 먼저 시행하는 선별 검사 (음성일 경우 루푸스일 확률이 극히 낮음).",
        type: "진단",      },
    ],
  },
  {
    id: "card-mtx",
    specialty: "Rheumatology",
    title: "메토트렉세이트",
    subtitle: "(MTX)",
    category: "treatment",
    note:
      "류마티스 관절염의 1차 선택 항류마티스제 (csDMARD)\n\n복용법: 매일 복용이 아닌 주 1회 또는 2회 분할 복용",
    errorNote:
      "엽산 길항 작용으로 인한 구내염, 탈모, 간독성, 골수 억제 부작용을 예방하기 위해 반드시 엽산 (Folic acid)을 병용 투여해야 함.",
    contraNote: "임산부 및 수유부 (심각한 기형 유발 위험), 중증 간질환 및 신질환 환자.",
    connections: [
      {
        target: "류마티스 관절염 (Rheumatoid Arthritis)",
        context: "염증 수치를 낮추고 관절 손상 진행을 막는 가장 핵심적인 근본 치료제.",
        type: "치료",      },
    ],
  },
  {
    id: "card-ana",
    specialty: "Rheumatology",
    title: "항핵항체 (ANA) 검사",
    subtitle: "",
    category: "diagnosis",
    note: "SLE 등 자가면역 질환 선별에 사용되는 검사.",
    errorNote: "",
    contraNote: "",
    connections: [],
  },
  {
    id: "card-pud",
    specialty: "Gastroenterology",
    title: "소화성 궤양",
    subtitle: "(Peptic Ulcer Disease)",
    category: "disease",
    note:
      "종류: 위궤양 (식후 통증 악화) vs 십이지장궤양 (공복 시 통증, 식사 후 완화)\n\n주요 원인: 헬리코박터 파일로리 (H. pylori) 감염, NSAIDs 약물 복용",
    errorNote:
      "위궤양은 악성(위암)과의 감별이 필수적이므로 내시경 조직검사와 추적 관찰이 반드시 필요하나, 십이지장궤양은 악성화 위험이 극히 낮아 조직검사가 필수는 아님.",
    contraNote: "출혈성 궤양 환자에게 아스피린, NSAIDs 투여 절대 금기.",
    connections: [
      {
        target: "상부위장관 내시경 (EGD)",
        context: "궤양의 위치, 크기, 활동성 출혈 여부를 확인하고 조직검사를 시행하는 확진 도구.",
        type: "진단",      },
    ],
  },
  {
    id: "card-egd",
    specialty: "Gastroenterology",
    title: "상부위장관 내시경",
    subtitle: "(EGD)",
    category: "diagnosis",
    note:
      "식도, 위, 십이지장 점막을 카메라로 직접 관찰하며, 필요시 지혈술이나 조직 생검을 즉각 수행하는 1차 검사",
    errorNote:
      "위장관 천공이 강하게 의심되는 급성 복증 (판자처럼 딱딱한 복부) 환자에게는 내시경 시 주입되는 공기가 천공 부위를 더 찢어지게 하므로 복부 CT를 먼저 촬영해야 함.",
    contraNote: "천공 의심 환자, 혈역학적으로 매우 불안정한 중증 환자.",
    connections: [
      {
        target: "소화성 궤양 (Peptic Ulcer Disease)",
        context: "명치 통증 환자에서 소화성 궤양 여부를 눈으로 확인하고 출혈을 지혈하는 핵심 술기.",
        type: "진단",      },
    ],
  },
  {
    id: "card-ppi",
    specialty: "Gastroenterology",
    title: "양성자 펌프 억제제",
    subtitle: "(PPI)",
    category: "treatment",
    note:
      "위산 분비의 최종 단계(H+/K+ ATPase)를 강력하게 차단하는 소화성 궤양 및 역류성 식도염 1차 치료제 (Omeprazole 등)",
    errorNote:
      "H2 수용체 길항제와 달리 식후에 복용하면 약효가 크게 떨어지므로, 반드시 아침 첫 식사 30분 전 공복에 복용하도록 복약지도해야 함.",
    contraNote: "심각한 간기능 장애 환자 (간성혼수 우려).",
    connections: [
      {
        target: "이중항혈소판요법 (DAPT)",
        context:
          "급성 심근경색으로 클로피도그렐(Clopidogrel)을 복용 중인 환자에게 오메프라졸을 병용하면 약효 상호작용으로 스텐트 혈전증 위험이 증가하므로 란소프라졸 등으로 대체 권장.",
        type: "금기",      },
    ],
  },
];
