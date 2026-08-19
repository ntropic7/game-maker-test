# Meeting Minutes Template

Use Korean for the minutes unless the user requests another language.

```markdown
# YYYY-MM-DD - 회의 제목

| 항목 | 내용 |
| --- | --- |
| 일시 | YYYY-MM-DD, Asia/Seoul |
| 세션 범위 | 현재 대화 세션 |
| 참석 | 사용자, Codex |
| 키워드 | 키워드1, 키워드2, 키워드3 |
| 검색 별칭 | english-alias, filename, technology |

## 한눈에 보기

회의의 목적과 가장 중요한 결론을 2-4문장으로 요약한다.

## 논의 내용

### 주제

- 사용자 요구 또는 문제
- 검토한 선택지와 핵심 근거
- 합의 여부

## 확정된 결정

| 결정 | 근거 | 영향 |
| --- | --- | --- |
| 확정 내용 | 확인된 이유 | 후속 범위 |

## 완료된 결과

- 실제로 완료하고 확인한 결과
- 관련 파일이나 검증 근거

## 계획 및 제안

- 아직 확정 또는 완료되지 않은 계획

## 미해결 사항

- 남은 질문, 위험, 차단 요인

## 실행 항목

| 실행 항목 | 담당 | 기한 | 상태 |
| --- | --- | --- | --- |
| 후속 작업 | 사용자/Codex/미정 | 날짜/미정 | 예정/진행/완료 |

## 관련 자료

- 저장소 파일, 공식 문서, 이전 회의록 링크
```

For `docs/meetings/INDEX.md`, use:

```markdown
# Meeting Minutes Index

`rg -i "keyword" docs/meetings`로 전체 회의록을 검색할 수 있다.

| 날짜 | 제목 | 키워드 및 검색 별칭 | 핵심 결정·결과 | 회의록 |
| --- | --- | --- | --- | --- |
| YYYY-MM-DD | 제목 | 키워드, alias | 한 줄 요약 | [열기](YYYY/MM/file.md) |
```
