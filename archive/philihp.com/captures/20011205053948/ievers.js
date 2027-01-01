var ie50 = window.navigator.appVersion.indexOf('MSIE 5.0');
var ie55 = window.navigator.appVersion.indexOf('MSIE 5.5');
var ie60 = window.navigator.appVersion.indexOf('MSIE 6.0');

if(ie50 == -1) ie50 = 0;
if(ie55 == -1) ie55 = 0;
if(ie60 == -1) ie60 = 0;

if(ie60)
{
 ie50 = ie60;
 ie55 = ie60;
}
if(ie55) 
{
 ie50 = ie55;
}