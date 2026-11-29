# 바나나 대작전 온라인 버전

기존 게임 화면/캐릭터/플레이 로직을 유지하고 다음 기능을 연결한 배포용 프로젝트입니다.

- 닉네임 + 비밀번호 회원가입 및 로그인
- 서버에 계정과 최고 점수 저장
- 브라우저를 새로 열어도 로그인 쿠키 유지(최대 30일)
- 서버가 보내는 SSE 이벤트로 세계랭킹 실시간 갱신
- 게스트 플레이 지원(게스트 점수는 세계랭킹에 등록되지 않음)
- 비밀번호는 서버에서 bcrypt 해시로 저장

## 1. Supabase 데이터베이스 준비

1. https://supabase.com 에서 새 프로젝트를 만듭니다.
2. 프로젝트의 **SQL Editor**를 엽니다.
3. 이 폴더의 `schema.sql` 전체를 실행합니다.
4. Project Settings → API에서 **Project URL**과 **service_role key**를 확인합니다.
   - `service_role key`는 비밀 키입니다. HTML이나 GitHub에 넣지 마세요.

## 2. Render 배포

1. 이 폴더의 파일 전체를 GitHub 저장소에 올립니다.
2. Render에서 **New → Web Service**를 선택하고 저장소를 연결합니다.
3. Runtime은 Node로 설정합니다.
4. Build Command: `npm install`
5. Start Command: `npm start`
6. Environment Variables에 아래 3개를 추가합니다.

| Key | Value |
|---|---|
| `SUPABASE_URL` | Supabase Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service_role key |
| `JWT_SECRET` | 32자 이상의 임의의 긴 비밀 문자열 |

`PORT`는 Render가 자동으로 지정하므로 보통 직접 넣을 필요가 없습니다.

## 3. 실행

Render 배포가 끝나면 생성된 `https://...onrender.com` 주소로 접속합니다. 첫 실행은 무료 인스턴스가 잠들어 있었다면 잠시 기다려야 할 수 있습니다.

## 주의

- 실시간 랭킹은 이 게임 서버가 전송하는 이벤트 스트림(SSE)으로 갱신됩니다.
- 이 프로젝트는 한 개의 Render 웹 서비스 인스턴스를 기준으로 구성했습니다.
- 게임 클라이언트가 보내는 점수를 서버에 저장하는 방식입니다. 변조까지 완전히 차단하는 경쟁형 안티치트 시스템은 아닙니다.
- 계정 비밀번호 재설정/이메일 복구는 아직 포함하지 않았습니다. 비밀번호를 잊으면 새 계정을 만들어야 합니다.
