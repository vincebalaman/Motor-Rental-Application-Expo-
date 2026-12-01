import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import MainSafe from '@/components/mainsafe';
import { dailyPrice } from '@/components/catalog-card';
import { MotorField, MotorFormButton, motorFormStyles as styles } from '@/components/motor-form';
import { useAuth } from '@/context/AuthContext';
import type { Booking } from '@/services/bookings';
import { createDemoPaymentService } from '@/services/demo-payments';
import { listPracticeReceipts, practiceAmount, practiceTotal, recordPracticeReceipt, type PracticeMethod, type PracticeReceipt } from '@/services/practice-in-person';

const methodLabels: Record<PracticeMethod,string> = { cash: 'Cash', gcash: 'GCash · paid directly', maya: 'Maya · paid directly' };
export default function InPersonPaymentAction({ booking, disabled = false }: { booking: Booking; disabled?: boolean }) {
  const { user } = useAuth();
  const service = useMemo(() => createDemoPaymentService(AsyncStorage), []);
  const [open,setOpen] = useState(false);
  const [loading,setLoading] = useState(false);
  const [verified,setVerified] = useState(false);
  const [busy,setBusy] = useState(false);
  const [review,setReview] = useState(false);
  const [saved,setSaved] = useState(false);
  const [receipts,setReceipts] = useState<PracticeReceipt[]>([]);
  const [online,setOnline] = useState(0);
  const [amount,setAmount] = useState('');
  const [method,setMethod] = useState<PracticeMethod>('cash');
  const [reference,setReference] = useState('');
  const [error,setError] = useState<string|null>(null);
  const active=useRef(true);const running=useRef(false);const requestId=useRef('');
  useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
  const remaining=Math.max(0,practiceTotal(booking)-online-receipts.reduce((sum,row)=>sum+row.amount,0));
  const load=async()=>{
    const [rows,checkout]=await Promise.all([listPracticeReceipts(AsyncStorage,booking),service.load(booking)]);
    if(active.current){setVerified(true);setReceipts(rows);setOnline(checkout?.outcome==='success'?checkout.amount:0);}
    return Math.max(0,practiceTotal(booking)-(checkout?.outcome==='success'?checkout.amount:0)-rows.reduce((sum,row)=>sum+row.amount,0));
  };
  const show=async()=>{
    if(running.current||disabled)return;
    running.current=true;setOpen(true);setLoading(true);setVerified(false);setError(null);setSaved(false);setReview(false);setReference('');setMethod('cash');
    requestId.current=`DEMO-IP-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,10)}`;
    try{const balance=await load();if(active.current)setAmount((balance/100).toFixed(2));}
    catch{if(active.current)setError('Could not read payment records. Close and reopen this form before confirming.');}
    finally{running.current=false;if(active.current)setLoading(false);}
  };
  const check=()=>{
    setError(null);
    try{const cents=practiceAmount(amount);if(cents>remaining)throw new Error('The amount exceeds the remaining balance.');if(reference.trim().length>120)throw new Error('Use at most 120 characters for the reference.');setReview(true);}
    catch(cause){setError(cause instanceof Error?cause.message:'Check the payment details.');}
  };
  const confirm=async()=>{
    if(running.current||!user||!review||loading||!verified)return;
    running.current=true;setBusy(true);setError(null);
    try{
      await recordPracticeReceipt(AsyncStorage,booking,user,{id:requestId.current,method,amount:practiceAmount(amount),reference},async()=>{const value=await service.load(booking);return value?.outcome==='success'?value.amount:0;});
      await load();if(active.current){setSaved(true);setReview(false);}
    }catch(cause){if(active.current)setError(cause instanceof Error?cause.message:'The receipt could not be saved. Check before retrying.');}
    finally{running.current=false;if(active.current)setBusy(false);}
  };
  if(user?.role!=='admin'||process.env.EXPO_PUBLIC_PAYMENT_MODE==='provider'||!['approved','in_use','completed'].includes(booking.status))return null;
  return <>
    <MotorFormButton title="Confirm in-person payment" tone="outline" busy={disabled} onPress={()=>void show()} />
    <Modal visible={open} animationType="slide" onRequestClose={()=>{if(!running.current)setOpen(false);}}>
      <MainSafe><KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==='ios'?'padding':'height'}><ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        <Text accessibilityRole="header" style={styles.header}>In-person payment</Text>
        <Text style={styles.subtitle}>{booking.motor_name}</Text>
        <Text style={styles.hint}>Practice payment record · saved on this device. This action does not transfer money or record pickup.</Text>
        <View style={styles.panel}><Text style={styles.sectionTitle}>Remaining balance</Text><Text style={styles.header}>{dailyPrice(remaining/100)}</Text><Text style={styles.hint}>{booking.status==='completed'?'Includes finalized late charges.':'Base rental only; late charges are finalized on return.'}</Text></View>
        {loading?<Text style={styles.hint}>Loading receipts…</Text>:!verified?<Text style={styles.hint}>Payment records must load before confirming a receipt.</Text>:saved?<View style={styles.panel}><Text accessibilityRole="alert" style={styles.sectionTitle}>In-person payment recorded</Text><Text style={styles.subtitle}>Recorded by {user.fullName}. Booking status is unchanged.</Text></View>:remaining>0?<View style={styles.panel}>
          <Text style={styles.sectionTitle}>{review?'Confirm the received payment':'Payment details'}</Text>
          {review?<><Text style={styles.subtitle}>{methodLabels[method]} · {dailyPrice(practiceAmount(amount)/100)}</Text>{!!reference.trim()&&<Text style={styles.hint}>Reference: {reference.trim()}</Text>}<Text style={styles.hint}>Confirm only the amount received directly from the client. The same confirmation is saved once.</Text><MotorFormButton title="Confirm payment received" busy={busy} onPress={()=>void confirm()} /><MotorFormButton title="Edit details" tone="outline" busy={busy} onPress={()=>setReview(false)} /></>:<>
            <View accessibilityRole="radiogroup" style={{gap:8}}>{(Object.keys(methodLabels) as PracticeMethod[]).map(value=><Pressable key={value} accessibilityRole="radio" accessibilityState={{checked:method===value}} onPress={()=>setMethod(value)} style={{padding:14,minHeight:48,borderWidth:1,borderColor:method===value?'#21484a':'#dce4dd',borderRadius:12,backgroundColor:method===value?'#edf2e9':'#fff'}}><Text style={styles.subtitle}>{method===value?'●':'○'} {methodLabels[value]}</Text></Pressable>)}</View>
            <MotorField label="Amount received (₱)" value={amount} onChangeText={setAmount} placeholder="0.00" keyboardType="decimal-pad" hint="Partial payments are allowed up to the remaining balance." />
            <MotorField label="Transaction reference (optional)" value={reference} onChangeText={setReference} placeholder="Receipt or transfer reference" maxLength={120} />
            <MotorFormButton title="Review payment" onPress={check} />
          </>}
        </View>:<Text style={styles.subtitle}>The recorded balance is settled. No additional payment is needed.</Text>}
        {receipts.map(row=><View key={row.id} style={styles.panel}><Text style={styles.sectionTitle}>{methodLabels[row.method]} · {dailyPrice(row.amount/100)}</Text>{!!row.reference&&<Text selectable style={styles.hint}>Reference: {row.reference}</Text>}<Text style={styles.hint}>{new Date(row.recordedAt).toLocaleString('en-PH',{timeZone:'Asia/Manila'})} PHT</Text><Text selectable style={styles.hint}>Recorded by: {row.recordedBy}</Text></View>)}
        {error&&<Text accessibilityRole="alert" style={styles.saveError}>{error}</Text>}
        <MotorFormButton title="Done" tone="outline" busy={busy||loading} onPress={()=>setOpen(false)} />
      </ScrollView></KeyboardAvoidingView></MainSafe>
    </Modal>
  </>;
}
