// -- Start of screenops.h --
//
//----------------------------------------------------
// Header file:  screenops.h
//
// Header file for console I/O operations in C++
// for Microsoft Visual C++  (version 4.0)
//
// This header file is provided by permission from
// Michael Cleary, a former CSC 114 student at NCSU.
//
// Usage:
// To use this header file you must first add it into
// the Include folder in your Visual C++ setup.
// Typically this folder is C:\Msdev\Include.
// Add this header file after your normal include
// files: <iostream.h> and/or <iomanip.h>
//
// This header file support the C++ operations:
// gotoxy
// clrscr
//
// Use of this header file is granted for personal
// use. You do not have rights to sell or distribute
// this header file. Copyright is reserved by
// its original owner.
//    
// ----------------------------------------------------
//

#ifndef SCREENOPS_H
#define SCREENOPS_H

#include <iostream.h>
#include <windows.h>
#include <stdio.h>

#define PERR(bSuccess, api) {if(!(bSuccess)) printf("%s:Error %d from %s on line %d\n",__FILE__, GetLastError(), api, __LINE__);}
// NOTE: above #define line must be all on one line - it doesn't work otherwise
 
//Function Prototypes
 
// Function cls
// This function will clear the screen in a console application. 
// Thi is a Microsoft defined function. Called as:
// cls(GetStdHandle(STD_OUTPUT_HANDLE))
void cls(HANDLE hConsole);		

// Function clrscr
// This is a new function that will clear the screen using the same syntax
// as defined in our typical C++ program definitions. Function is called
// as clrscr(); from within your C++ program
void clrscr();					

// Function gotoxy
// This function will move the cursor to a specific column and row
// position in the console window of a console application.
void gotoxy(int x, int y);			// function prototype


// Function Definitions:

//----------------------------------------------------------
// Function: clrscr
// This function, when called will clear the screen for
// a typical C++ (console based application).
// No argument are requried. No results are returned.
// For consistency with EOS you should use this function 
// call when witing your C++ programs.
//----------------------------------------------------------
void clrscr()				
{  //clrscr
cls(GetStdHandle(STD_OUTPUT_HANDLE));
}  //clrscr


//---------------------------------------------------------
// Function:  cls
// This function is called by the function clrscr.
// This function will lookup the console handle for the
// actual console and execute the command to clear the
// screen from within Visual C++
//---------------------------------------------------------
void cls(HANDLE hConsole)
{ //cls

COORD coordScreen = {0, 0};			// home the cursor
 
BOOL bSuccess;
DWORD cCharsWritten;
CONSOLE_SCREEN_BUFFER_INFO csbi;	// to get buffer info
DWORD dwConSize;					// # of character cells in the current buffer
  
// get the # of character cells in the current buffer 
bSuccess = GetConsoleScreenBufferInfo(hConsole, &csbi);
PERR(bSuccess, "GetConsoleScreenBufferInfo");
dwConSize = csbi.dwSize.X * csbi.dwSize.Y;
	
// fill the entire screen with blanks 
bSuccess = FillConsoleOutputCharacter(hConsole, (TCHAR) ' ', dwConSize,
	coordScreen, &cCharsWritten);
PERR(bSuccess, "FillConsoleOutputCharacter");
  
// get the current text attribute 	
bSuccess = GetConsoleScreenBufferInfo(hConsole, &csbi);
PERR(bSuccess, "ConsoleScreenBufferInfo");
 
// now set the buffer's attributes accordingly 
bSuccess = FillConsoleOutputAttribute(hConsole, csbi.wAttributes, dwConSize,
   coordScreen, &cCharsWritten);
PERR(bSuccess, "FillConsoleOutputAttribute");
 
 
// put the cursor at (0, 0) 
bSuccess = SetConsoleCursorPosition(hConsole, coordScreen);
PERR(bSuccess, "SetConsoleCursorPosition");
//return;
} //cls
 
 
//-------------------------------------------------------------
// Function: gotoxy
// This function will move the cursor in the console window
// application to the given column and row position. The 
// first argument is the column position and the second 
// argument is the row position.  The upper right corner (home)
// in Microsoft Visual C++ is (0,0) while on UNIX (VT100) it 
// is (1,1). This funciton converts the UNIX syntax into the
// appropriate Visual C++ syntax.
//--------------------------------------------------------------
void gotoxy(int col, int row)			
{ //gotoxy
	
//Decrement the column and row values to convert from UNIX
// syntax for home to Visual C++ home (1,1) -> (0,0).
col--;
row--;

// Now put the column and row coordinates into a screen
// coordinate structure for use in C++.
COORD coordScreen;
coordScreen.X = col;			
coordScreen.Y = row;

// Now set the cursor to the proper position.
int result;
result = SetConsoleCursorPosition(GetStdHandle(STD_OUTPUT_HANDLE), coordScreen);
if (!result)
cerr << "Console psn: " << col << " , " << row << " is invalid!" << flush; 
} //gotoxy



// This Section is written by Josh Collins, 1999

// Example:
//  SetAttr(BrightBlue + BgWhite);
//
// Result:
//  Blue Text on a White Background

void SetAttr(unsigned short Attrib)
{
	BOOL bSuccess;

	bSuccess = SetConsoleTextAttribute(GetStdHandle(STD_OUTPUT_HANDLE), Attrib);
	PERR(bSuccess, "SetConsoleTextAttribute");
}

// Various Colors
#define Black		0
#define	Red			FOREGROUND_RED
#define Brown		FOREGROUND_RED	     + FOREGROUND_GREEN
#define Green		FOREGROUND_GREEN
#define BlueGreen   FOREGROUND_GREEN     + FOREGROUND_BLUE
#define Blue		FOREGROUND_BLUE
#define Purple		FOREGROUND_BLUE      + FOREGROUND_RED
#define Gray        FOREGROUND_RED       + FOREGROUND_GREEN  + FOREGROUND_BLUE

#define BrightGreen  FOREGROUND_INTENSITY + FOREGROUND_GREEN
#define Cyan		 FOREGROUND_INTENSITY + FOREGROUND_GREEN  + FOREGROUND_BLUE
#define BrightBlue	 FOREGROUND_INTENSITY + FOREGROUND_BLUE
#define BrightPurple FOREGROUND_INTENSITY + FOREGROUND_BLUE   + FOREGROUND_RED
#define BrightRed    FOREGROUND_INTENSITY + FOREGROUND_RED
#define Yellow		 FOREGROUND_INTENSITY + FOREGROUND_RED    + FOREGROUND_GREEN
#define White		 FOREGROUND_INTENSITY + FOREGROUND_RED    + FOREGROUND_GREEN  + FOREGROUND_BLUE

#define BgBlack			0
#define	BgRed			BACKGROUND_RED
#define BgBrown			BACKGROUND_RED	     + BACKGROUND_GREEN
#define BgGreen			BACKGROUND_GREEN
#define BgBlueGreen		BACKGROUND_GREEN     + BACKGROUND_BLUE
#define BgBlue			BACKGROUND_BLUE
#define BgPurple		BACKGROUND_BLUE      + BACKGROUND_RED
#define BgGray			BACKGROUND_RED       + BACKGROUND_GREEN  + BACKGROUND_BLUE

#define BgBrightGreen	BACKGROUND_INTENSITY + BACKGROUND_GREEN
#define BgCyan			BACKGROUND_INTENSITY + BACKGROUND_GREEN  + BACKGROUND_BLUE
#define BgBrightBlue	BACKGROUND_INTENSITY + BACKGROUND_BLUE
#define BgBrightPurple	BACKGROUND_INTENSITY + BACKGROUND_BLUE   + BACKGROUND_RED
#define BgBrightRed		BACKGROUND_INTENSITY + BACKGROUND_RED
#define BgYellow		BACKGROUND_INTENSITY + BACKGROUND_RED    + BACKGROUND_GREEN
#define BgWhite			BACKGROUND_INTENSITY + BACKGROUND_RED    + BACKGROUND_GREEN  + BACKGROUND_BLUE

#endif
// -- End of screenops.h --
