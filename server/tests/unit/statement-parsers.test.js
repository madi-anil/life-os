import { describe, expect, it } from 'vitest';
import {
  normalizeStatementDate,
  parseCsvStatement,
  parseOfxStatement,
} from '../../../client/src/lib/statementParsers.js';

describe('client/lib/statementParsers', () => {
  describe('normalizeStatementDate', () => {
    it.each([
      ['2026-12-15', '2026-12-15'],
      ['2026-12-15T14:30:00Z', '2026-12-15'],
      ['15/12/2026', '2026-12-15'],
      ['05/01/2026', '2026-01-05'],
      ['15-12-26', '2026-12-15'],
      ['01-02-26', '2026-02-01'],
      ['15 Dec 2026', '2026-12-15'],
      ['05-Jan-2026', '2026-01-05'],
      ['20261215', '2026-12-15'],
      ['20261215183000[+5:30:IST]', '2026-12-15'],
    ])('normalizes "%s" -> "%s"', (input, expected) => {
      expect(normalizeStatementDate(input)).toBe(expected);
    });

    it.each([
      '',
      '   ',
      null,
      undefined,
      'not-a-date',
      '2026-02-30',
      '32/01/2026',
      '15-13-2026',
      '99-99-99',
      '20261301',
    ])('returns null for invalid date %p', (input) => {
      expect(normalizeStatementDate(input)).toBeNull();
    });
  });

  describe('parseCsvStatement', () => {
    it('parses HDFC-style CSV with bank preamble lines, quoted commas, Withdrawal/Deposit columns, and Ref No.', () => {
      const hdfcCsv = [
        'HDFC BANK LIMITED,,,,',
        'Account No :,XXXXXX1234,,,',
        'Statement From : 01/12/2026 To : 15/12/2026,,,,',
        '',
        'Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance',
        '01/12/2026,Opening Balance,,,0.00,0.00,50000.00',
        '05/12/2026,"UPI/P2M/412345678901/SWIGGY, BENGALURU/Dinner order",0000412345678901,05/12/2026,"1,240.50",,48759.50',
        '10/12/2026,"NEFT CR-ACME CORP-PAYROLL, DEC",NEFT99887766,10/12/2026,,"55,000.00",103759.50',
        '12/12/2026,Zero Fee Adjustment,REF000,12/12/2026,0.00,0.00,103759.50',
        '15/12/2026,Closing Balance,,,0.00,0.00,103759.50',
      ].join('\r\n');

      const txns = parseCsvStatement(hdfcCsv);
      expect(txns).toHaveLength(2);

      expect(txns[0]).toMatchObject({
        title: 'UPI/P2M/412345678901/SWIGGY, BENGALURU/Dinner order',
        merchant: 'SWIGGY, BENGALURU',
        amount: 1240.5,
        category: 'Food',
        entry_type: 'expense',
        payment_method: 'upi',
        spent_on: '2026-12-05',
        ref: '0000412345678901',
      });

      expect(txns[1]).toMatchObject({
        title: 'NEFT CR-ACME CORP-PAYROLL, DEC',
        amount: 55000,
        entry_type: 'income',
        payment_method: 'bank_transfer',
        spent_on: '2026-12-10',
        ref: 'NEFT99887766',
      });
    });

    it('parses SBI/ICICI-style CSV with Txn Date, Particulars, Amount, and Dr/Cr indicator', () => {
      const sbiCsv = [
        'Account Name,Primary Savings',
        'Branch,Indiranagar',
        'Txn Date,Particulars,Ref No,Amount,Dr/Cr,Balance',
        '03-12-26,POS 4321XXXX9012 AMAZON INDIA,REF712345678903,"1,899.00",Dr,"24,101.00"',
        '08 Dec 2026,UPI/CR/612345678902/CASHBACK REWARD,,250.75,Cr,"24,351.75"',
        '09-12-26,Zero Debit Test,,-,Dr,"24,351.75"',
      ].join('\n');

      const txns = parseCsvStatement(sbiCsv);
      expect(txns).toHaveLength(2);

      expect(txns[0]).toMatchObject({
        title: 'POS 4321XXXX9012 AMAZON INDIA',
        merchant: 'AMAZON INDIA',
        amount: 1899,
        category: 'Shopping',
        entry_type: 'expense',
        payment_method: 'card',
        spent_on: '2026-12-03',
        ref: 'REF712345678903',
      });

      expect(txns[1]).toMatchObject({
        title: 'UPI/CR/612345678902/CASHBACK REWARD',
        merchant: 'CASHBACK REWARD',
        amount: 250.75,
        entry_type: 'income',
        payment_method: 'upi',
        spent_on: '2026-12-08',
        ref: '612345678902',
      });
    });

    it('skips zero-amount, blank, and opening/closing balance rows cleanly', () => {
      const csv = [
        'Date,Description,Debit,Credit',
        '2026-12-01,Opening Balance,0,50000',
        '2026-12-02,Brought Forward,1000,',
        '2026-12-03,Empty Amount Row,,',
        '2026-12-04,Zero Amount Row,0.00,',
        '2026-12-05,Uber Trip,345.25,',
        '2026-12-31,Closing Balance,,49654.75',
      ].join('\n');

      const txns = parseCsvStatement(csv);
      expect(txns).toHaveLength(1);
      expect(txns[0]).toMatchObject({
        title: 'Uber Trip',
        amount: 345.25,
        category: 'Travel',
        entry_type: 'expense',
        spent_on: '2026-12-05',
      });
    });
  });

  describe('parseOfxStatement', () => {
    it('parses <STMTTRN> debit and credit blocks with TRNAMT, DTPOSTED, NAME, MEMO, and FITID', () => {
      const ofx = `
OFXHEADER:100
DATA:OFXSGML
<OFX>
  <BANKMSGSRSV1>
    <STMTTRNRS>
      <STMTRS>
        <BANKTRANLIST>
          <STMTTRN>
            <TRNTYPE>DEBIT
            <DTPOSTED>20261206120000[+5:30:IST]
            <TRNAMT>-480.50
            <FITID>FIT-DEBIT-001
            <NAME>Zomato
            <MEMO>UPI/P2M/412345678901/Zomato Order
          </STMTTRN>
          <STMTTRN>
            <TRNTYPE>CREDIT
            <DTPOSTED>20261201
            <TRNAMT>65000.00
            <FITID>FIT-CREDIT-001
            <NAME>Acme Payroll
            <MEMO>Monthly Salary
          </STMTTRN>
          <STMTTRN>
            <TRNTYPE>OTHER
            <DTPOSTED>20261207
            <TRNAMT>0.00
            <FITID>FIT-ZERO-001
            <NAME>Zero Balance Check
          </STMTTRN>
        </BANKTRANLIST>
      </STMTRS>
    </STMTTRNRS>
  </BANKMSGSRSV1>
</OFX>`;

      const txns = parseOfxStatement(ofx);
      expect(txns).toHaveLength(2);

      expect(txns[0]).toMatchObject({
        title: 'Zomato - UPI/P2M/412345678901/Zomato Order',
        amount: 480.5,
        category: 'Food',
        entry_type: 'expense',
        payment_method: 'upi',
        spent_on: '2026-12-06',
        ref: 'FIT-DEBIT-001',
      });

      expect(txns[1]).toMatchObject({
        title: 'Acme Payroll - Monthly Salary',
        merchant: 'Acme Payroll',
        amount: 65000,
        entry_type: 'income',
        payment_method: 'bank_transfer',
        spent_on: '2026-12-01',
        ref: 'FIT-CREDIT-001',
      });
    });
  });
});
